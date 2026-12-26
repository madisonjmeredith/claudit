#!/usr/bin/env node
// Pass 1: a GA4 property's settings and the health of the data it received.
//
//   node ga4-property.mjs --find G-XXXXXXXXXX
//   node ga4-property.mjs <property-id> [--host example.com] [--days 28]
//                         [--start YYYY-MM-DD --end YYYY-MM-DD]
//                         [--save <dir> | --fixtures <dir>]
//
// Auth is Application Default Credentials with the analytics.readonly scope.

import { count, createClient, createOutput, fmt, label, parseArgs, share } from '../../../shared/scripts/lib.mjs';

const THRESHOLDS = {
  outageRatio: 0.5,
  unassignedShare: 0.05,
  notSetLandingShare: 0.05,
};
const PAYMENT_SOURCES = /paypal|stripe|klarna|afterpay|affirm|sezzle|braintree|shop\.app|shop_pay|shoppay|checkout\.shopify|pay\.shopify|amazon|adyen|squareup|quadpay|zip\.co|truemed|authorize\.net|checkout\.com/i;
const INTERNAL_SOURCES = /admin\.shopify\.com|myshopify\.com|shopifypreview\.com|app\.hubspot\.com|wp-admin|localhost|staging/i;
const PII_KEYS = 'e-?mail|email_address|phone|tel|mobile|first_?name|last_?name|fname|lname|full_?name|address|street|zip|postal_?code|password|pwd|ssn|dob|birth';
const TOKEN_KEYS = 'token|access_token|auth_token|session_token|api_key|apikey|reset_token|secret';
const PII_URL_FILTER = `@|%40|[?&](${PII_KEYS})=`;
const TOKEN_URL_FILTER = `[?&](${TOKEN_KEYS})=`;
const PII_KEY = new RegExp(`^(${PII_KEYS})$`, 'i');
const TOKEN_KEY = new RegExp(`^(${TOKEN_KEYS})$`, 'i');
const ID_SHAPED = /^[0-9]+$|^[0-9a-f-]{16,}$/i;
const EMAIL = /[^\s@/?&=]+@[^\s@/?&=]+\.[a-z]{2,}/i;
const SANDBOX_PATH = '^/web-pixels|/wpm@';
const ECOMMERCE_EVENTS = ['view_item_list', 'select_item', 'view_item', 'add_to_cart', 'view_cart', 'begin_checkout', 'add_shipping_info', 'add_payment_info', 'purchase'];
const ENHANCED_EVENTS = new Set(['scroll', 'click', 'file_download', 'video_start', 'video_progress', 'video_complete', 'form_start', 'form_submit', 'view_search_results']);
const ENHANCED_OVERLAP = { scrolls: /scroll/i, fileDownloads: /download/i, videoEngagement: /video/i, formInteractions: /form/i, siteSearch: /search/i };

const args = parseArgs(process.argv.slice(2), { days: 28 });
args.property = args._[0];
args.days = Number(args.days);
if (args.find) await findProperty(args.find);
if (!args.property) {
  console.error('usage: ga4-property.mjs <property-id> [--host example.com] [--days 28] [--start YYYY-MM-DD --end YYYY-MM-DD] [--save dir | --fixtures dir]');
  process.exit(2);
}
const P = 'properties/' + args.property.replace(/^properties\//, '');
const { call, errors } = createClient(args);
const { section, line, finish } = createOutput();

async function findProperty(measurementId) {
  const { call: get, errors: errs } = createClient(args);
  const out = createOutput();
  const summaries = [];
  let page = '';
  do {
    const res = await get(`account-summaries${page ? '-' + page.slice(0, 8) : ''}`, `https://analyticsadmin.googleapis.com/v1beta/accountSummaries?pageSize=200${page ? '&pageToken=' + page : ''}`);
    if (res.error) { out.line('ERROR', 'account summaries: ' + res.error); out.finish(errs); }
    summaries.push(...(res.data.accountSummaries || []));
    page = res.data.nextPageToken || '';
  } while (page);
  const props = summaries.flatMap(a => (a.propertySummaries || []).map(p => ({ ...p, accountName: a.displayName })));
  console.log(`Looking for ${measurementId} across ${props.length} properties this login can read`);
  const found = [];
  for (const p of props) {
    const res = await get(`streams-${p.property.split('/')[1]}`, `https://analyticsadmin.googleapis.com/v1beta/${p.property}/dataStreams`);
    if (res.error) { out.line('ERROR', `${p.property}: ${res.error}`); continue; }
    for (const st of res.data.dataStreams || []) if (st.webStreamData?.measurementId === measurementId) found.push({ p, st });
  }
  if (!found.length) out.line('CHECK', `no property this login can read has ${measurementId}; ask for Viewer access to the property it belongs to`);
  for (const { p, st } of found) out.line('·', `${p.property} "${p.displayName}" in account "${p.accountName}", stream "${st.displayName}" ${st.webStreamData.defaultUri || ''}`);
  out.finish(errs);
}

const admin = (version, path) => `https://analyticsadmin.googleapis.com/${version}/${path}`;
const [property, streams, retention, signals, keyEvents, customDims, customMetrics, adsLinks, bqLinks, attribution, annotations, channelGroups, audiences] = await Promise.all([
  call('admin-property', admin('v1beta', P)),
  call('admin-streams', admin('v1beta', P + '/dataStreams')),
  call('admin-retention', admin('v1beta', P + '/dataRetentionSettings')),
  call('admin-signals', admin('v1alpha', P + '/googleSignalsSettings')),
  call('admin-key-events', admin('v1beta', P + '/keyEvents')),
  call('admin-custom-dimensions', admin('v1beta', P + '/customDimensions')),
  call('admin-custom-metrics', admin('v1beta', P + '/customMetrics')),
  call('admin-ads-links', admin('v1beta', P + '/googleAdsLinks')),
  call('admin-bigquery-links', admin('v1alpha', P + '/bigQueryLinks')),
  call('admin-attribution', admin('v1alpha', P + '/attributionSettings')),
  call('admin-annotations', admin('v1alpha', P + '/reportingDataAnnotations')),
  call('admin-channel-groups', admin('v1alpha', P + '/channelGroups')),
  call('admin-audiences', admin('v1alpha', P + '/audiences')),
]);

const webStreams = list(streams.data, 'dataStreams').filter(s => s.type === 'WEB_DATA_STREAM');
const streamDetails = await Promise.all(webStreams.map(async s => {
  const id = s.name.split('/').pop();
  const [enhanced, redaction, mpSecrets] = await Promise.all([
    call(`admin-stream-${id}-enhanced`, admin('v1alpha', s.name + '/enhancedMeasurementSettings')),
    call(`admin-stream-${id}-redaction`, admin('v1alpha', s.name + '/dataRedactionSettings')),
    call(`admin-stream-${id}-mp-secrets`, admin('v1beta', s.name + '/measurementProtocolSecrets')),
  ]);
  return { stream: s, enhanced, redaction, mpSecrets };
}));

const siteHosts = (args.host ? [args.host] : webStreams.map(s => s.webStreamData?.defaultUri || ''))
  .map(h => h.replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^www\./, '').toLowerCase())
  .filter(Boolean);

const dateRange = args.start && args.end
  ? { startDate: args.start, endDate: args.end }
  : { startDate: `${args.days + 1}daysAgo`, endDate: '2daysAgo' };
const eq = (fieldName, value) => ({ filter: { fieldName, stringFilter: { value } } });
const regex = (fieldName, value) => ({ filter: { fieldName, stringFilter: { matchType: 'PARTIAL_REGEXP', value, caseSensitive: false } } });
const [daily, hosts, channels, unassigned, referrals, landing, events, sandboxEvents, purchases, piiUrls, tokenUrls] = await Promise.all([
  // Zero-data days are omitted from the response unless keepEmptyRows is set, which would hide outages.
  report('report-daily', { dimensions: ['date'], metrics: ['sessions', 'eventCount', 'keyEvents', 'transactions', 'purchaseRevenue'], orderBys: [{ dimension: { dimensionName: 'date' } }], keepEmptyRows: true, limit: 1000, metricAggregations: ['TOTAL'] }),
  report('report-hosts', { dimensions: ['hostName'], metrics: ['sessions', 'eventCount'], limit: 1000 }),
  report('report-channels', { dimensions: ['sessionDefaultChannelGroup'], metrics: ['sessions', 'keyEvents', 'purchaseRevenue'], limit: 100 }),
  report('report-unassigned', { dimensions: ['sessionSourceMedium'], metrics: ['sessions'], dimensionFilter: eq('sessionDefaultChannelGroup', 'Unassigned'), limit: 10 }),
  report('report-referrals', { dimensions: ['sessionSource'], metrics: ['sessions', 'transactions'], dimensionFilter: eq('sessionMedium', 'referral'), limit: 1000 }),
  report('report-landing', { dimensions: ['landingPage'], metrics: ['sessions'], dimensionFilter: eq('landingPage', '(not set)'), limit: 10 }),
  report('report-events', { dimensions: ['eventName'], metrics: ['eventCount', 'totalUsers'], limit: 10000 }),
  report('report-sandbox-pages', { dimensions: ['pagePath', 'eventName'], metrics: ['eventCount'], dimensionFilter: regex('pagePath', SANDBOX_PATH), limit: 250000 }),
  report('report-purchases', { dimensions: ['transactionId'], metrics: ['eventCount', 'purchaseRevenue'], dimensionFilter: eq('eventName', 'purchase'), limit: 250000 }),
  report('report-pii-urls', { dimensions: ['pagePathPlusQueryString'], metrics: ['screenPageViews'], dimensionFilter: regex('pagePathPlusQueryString', PII_URL_FILTER), limit: 100000 }),
  report('report-token-urls', { dimensions: ['pagePathPlusQueryString'], metrics: ['screenPageViews'], dimensionFilter: regex('pagePathPlusQueryString', TOKEN_URL_FILTER), limit: 100000 }),
]);

printSetup();
printData();
finish(errors);

function printSetup() {
  const p = property.data;
  console.log(`GA4 ${P}${p ? ` — ${p.displayName}` : ''}`);
  if (!p) return line('ERROR', property.error);
  console.log(`  ${p.timeZone}, ${p.currencyCode}, ${p.industryCategory || 'no industry set'}, created ${p.createTime?.slice(0, 10)}`);
  section('Setup');

  if (streams.error) line('ERROR', 'streams: ' + streams.error);
  else {
    for (const s of list(streams.data, 'dataStreams')) line('·', `stream ${s.type.replace('_DATA_STREAM', '').toLowerCase()} "${s.displayName}" ${s.webStreamData?.measurementId || ''} ${s.webStreamData?.defaultUri || ''}`);
    if (webStreams.length > 1) line('CHECK', `${webStreams.length} web streams; confirm they aren't the same site counted twice`);
  }

  if (retention.error) line('ERROR', 'retention: ' + retention.error);
  else {
    const r = retention.data.eventDataRetention;
    line(r === 'TWO_MONTHS' ? 'CHECK' : '·', `event data retention ${label(r)}${r === 'TWO_MONTHS' ? '; explorations can only look back two months, and 14 is available' : ''}`);
  }

  if (signals.error) line('ERROR', 'Google signals: ' + signals.error);
  else line('·', `Google signals ${label(signals.data.state || 'unspecified').replace('google signals ', '')}`);

  for (const { stream, enhanced, redaction, mpSecrets } of streamDetails) {
    const id = stream.webStreamData?.measurementId || stream.name;
    if (enhanced.error) line('ERROR', `${id} enhanced measurement: ${enhanced.error}`);
    else {
      // Settings that are off are omitted from the response, not sent as false.
      const e = enhanced.data;
      const flags = ['scrolls', 'outboundClicks', 'siteSearch', 'videoEngagement', 'fileDownloads', 'pageChanges', 'formInteractions'];
      line('·', `${id} enhanced measurement ${e.streamEnabled ? 'on' : 'off'}${e.streamEnabled ? `: ${flags.filter(f => e[f + 'Enabled']).join(', ') || 'no events'}; off: ${flags.filter(f => !e[f + 'Enabled']).join(', ') || 'none'}` : ''}`);
    }
    if (redaction.error) line('ERROR', `${id} data redaction: ${redaction.error}`);
    else {
      const r = redaction.data;
      line('·', `${id} data redaction: email ${r.emailRedactionEnabled ? 'on' : 'off'}, query parameters ${r.queryParameterRedactionEnabled ? `on (${(r.queryParameterKeys || []).join(', ')})` : 'off'}`);
    }
    if (mpSecrets.error) line('ERROR', `${id} Measurement Protocol secrets: ${mpSecrets.error}`);
    else line('·', `${id} Measurement Protocol secrets listed: ${list(mpSecrets.data, 'measurementProtocolSecrets').length}`);
  }

  if (keyEvents.error) line('ERROR', 'key events: ' + keyEvents.error);
  else {
    const counts = new Map((events.rows || []).map(r => [r.d[0], r.m[0]]));
    const ke = list(keyEvents.data, 'keyEvents');
    if (!ke.length) line('CHECK', 'no key events configured');
    for (const k of ke) {
      const n = events.error ? null : counts.get(k.eventName) || 0;
      line(n === 0 ? 'CHECK' : '·', `key event ${k.eventName} (${label(k.countingMethod || 'ONCE_PER_EVENT')}): ${n == null ? 'received count unknown' : fmt(n) + ' received'}`);
    }
  }

  if (customDims.error) line('ERROR', 'custom dimensions: ' + customDims.error);
  else {
    const dims = list(customDims.data, 'customDimensions');
    const byScope = count(dims.map(d => label(d.scope)));
    line('·', `custom dimensions ${dims.length}${dims.length ? ` (${Object.entries(byScope).map(([k, v]) => `${v} ${k}`).join(', ')}): ${dims.map(d => d.parameterName).join(', ')}` : ''}`);
  }
  if (customMetrics.error) line('ERROR', 'custom metrics: ' + customMetrics.error);
  else line('·', `custom metrics ${list(customMetrics.data, 'customMetrics').length}`);

  line(adsLinks.error ? 'ERROR' : '·', adsLinks.error ? 'Google Ads links: ' + adsLinks.error : `Google Ads links ${list(adsLinks.data, 'googleAdsLinks').length}`);
  line(bqLinks.error ? 'ERROR' : '·', bqLinks.error ? 'BigQuery links: ' + bqLinks.error : `BigQuery links ${list(bqLinks.data, 'bigqueryLinks', 'bigQueryLinks').length}`);

  if (attribution.error) line('ERROR', 'attribution: ' + attribution.error);
  else {
    const a = attribution.data;
    const lookback = s => label(String(s || '').replace(/^.*WINDOW_/, ''));
    line('·', `attribution model ${label(a.reportingAttributionModel)}, lookback ${lookback(a.acquisitionConversionEventLookbackWindow)} for acquisition key events and ${lookback(a.otherConversionEventLookbackWindow)} for the rest`);
  }

  if (channelGroups.error) line('ERROR', 'channel groups: ' + channelGroups.error);
  else {
    const groups = list(channelGroups.data, 'channelGroups');
    const custom = groups.filter(g => !g.systemDefined);
    line('·', `channel groups ${groups.length}${custom.length ? ` (custom: ${custom.map(g => `"${g.displayName}"${g.primary ? ' primary' : ''}`).join(', ')})` : ''}`);
  }
  line(audiences.error ? 'ERROR' : '·', audiences.error ? 'audiences: ' + audiences.error : `audiences ${list(audiences.data, 'audiences').length}`);

  if (annotations.error) line('ERROR', 'annotations: ' + annotations.error);
  else {
    const notes = list(annotations.data, 'reportingDataAnnotations');
    const dates = notes.map(n => n.annotationDate ? isoDate(n.annotationDate) : n.annotationDateRange ? isoDate(n.annotationDateRange.startDate) : '').filter(Boolean).sort();
    line('·', `annotations ${notes.length}${dates.length ? `, latest ${dates.at(-1)}` : ''}`);
  }
}

function printData() {
  const d = daily.rows || [];
  const window = d.length ? `${ymd(d[0].d[0])} to ${ymd(d.at(-1).d[0])}, ${d.length} days` : `${dateRange.startDate} to ${dateRange.endDate}`;
  section(`Data, ${window}`);

  if (daily.error) line('ERROR', 'daily totals: ' + daily.error);
  else {
    const t = d.reduce((a, r) => a.map((v, i) => v + r.m[i]), [0, 0, 0, 0, 0]);
    // Sessions don't add up across day rows (GA4 estimates them), so use the total GA4 returns for the whole window.
    if (daily.totals) t[0] = daily.totals[0];
    const currency = property.data?.currencyCode || '';
    line('·', `sessions ${fmt(t[0])}, events ${fmt(t[1])}, key events ${fmt(t[2])}, transactions ${fmt(t[3])}, revenue ${fmt(t[4], 2)} ${currency}`);
    const sessions = d.map(r => r.m[0]).sort((a, b) => a - b);
    const median = sessions[Math.floor(sessions.length / 2)] || 0;
    const low = d.filter(r => r.m[0] < median * THRESHOLDS.outageRatio);
    if (low.length) line('CHECK', `${low.length} day${low.length === 1 ? '' : 's'} under half the median of ${fmt(median)} sessions, possible tracking gaps: ${low.map(r => `${ymd(r.d[0])} (${fmt(r.m[0])})`).join(', ')}`);
    else line('OK', `no day under half the median of ${fmt(median)} sessions`);
    flags(daily);
  }

  if (hosts.error) line('ERROR', 'hostnames: ' + hosts.error);
  else {
    const rows = hosts.rows;
    const total = sum(rows, 0);
    const kind = h => h === '(not set)' ? 'not set' : siteHosts.some(b => h === b || h === 'www.' + b) ? 'site' : siteHosts.some(b => h.endsWith('.' + b)) ? 'subdomain' : 'other';
    const groups = { site: [], subdomain: [], 'not set': [], other: [] };
    for (const r of rows) groups[kind(r.d[0].toLowerCase())].push(r);
    line('·', `site hostnames (${siteHosts.join(', ') || 'none known; pass --host'}): ${share(sum(groups.site, 0), total)} of sessions`);
    if (groups.subdomain.length) line('CHECK', `subdomains: ${groups.subdomain.map(r => `${r.d[0]} ${fmt(r.m[0])}`).join(', ')}; check that visits crossing to them aren't split into new sessions`);
    if (groups['not set'].length) line('CHECK', `hostname (not set): ${fmt(sum(groups['not set'], 0))} sessions, ${fmt(sum(groups['not set'], 1))} events; usually events sent server-side without a page URL`);
    if (groups.other.length) line('CHECK', `other hostnames (${share(sum(groups.other, 0), total)} of sessions): ${groups.other.slice(0, 10).map(r => `${r.d[0]} ${fmt(r.m[0])}`).join(', ')}${groups.other.length > 10 ? `, and ${groups.other.length - 10} more` : ''}`);
    else line('OK', 'no traffic from unrelated hostnames');
    flags(hosts);
  }

  if (channels.error) line('ERROR', 'channels: ' + channels.error);
  else {
    const total = sum(channels.rows, 0);
    const un = channels.rows.find(r => r.d[0] === 'Unassigned');
    const unShare = un ? un.m[0] / total : 0;
    line('·', 'channels: ' + channels.rows.slice(0, 8).map(r => `${r.d[0]} ${share(r.m[0], total)}`).join(', '));
    line(unShare > THRESHOLDS.unassignedShare ? 'CHECK' : 'OK', `Unassigned ${share(un?.m[0] || 0, total)} of sessions${un ? `, ${fmt(un.m[1])} key events` : ''}`);
    if (un && !unassigned.error && unassigned.rows.length) line('·', 'Unassigned by source / medium: ' + unassigned.rows.slice(0, 5).map(r => `${r.d[0]} ${fmt(r.m[0])}`).join(', '));
    flags(channels);
  }

  if (referrals.error) line('ERROR', 'referrals: ' + referrals.error);
  else {
    const self = referrals.rows.filter(r => siteHosts.some(b => r.d[0].toLowerCase().includes(b)));
    const internal = referrals.rows.filter(r => !self.includes(r) && INTERNAL_SOURCES.test(r.d[0]));
    const pay = referrals.rows.filter(r => !self.includes(r) && !internal.includes(r) && PAYMENT_SOURCES.test(r.d[0]));
    const all = daily.error ? null : (daily.rows || []).reduce((a, r) => a + r.m[0], 0);
    const describe = rs => rs.slice(0, 8).map(r => `${r.d[0]} ${fmt(r.m[0])}${r.m[1] ? ` (${fmt(r.m[1])} transactions)` : ''}`).join(', ');
    if (self.length) line('CHECK', `self-referrals ${fmt(sum(self, 0))} sessions${all ? ` (${share(sum(self, 0), all)})` : ''}: ${describe(self)}`);
    else line('OK', 'no self-referrals');
    if (pay.length) line('CHECK', `payment-provider referrals ${fmt(sum(pay, 0))} sessions: ${describe(pay)}`);
    else line('OK', 'no payment-provider referrals');
    if (internal.length) line('CHECK', `referrals from admin, preview, or staging tools ${fmt(sum(internal, 0))} sessions: ${describe(internal)}`);
    flags(referrals);
  }

  if (landing.error) line('ERROR', 'landing page (not set): ' + landing.error);
  else if (!daily.error) {
    const all = (daily.rows || []).reduce((a, r) => a + r.m[0], 0);
    const n = sum(landing.rows, 0);
    line(all && n / all > THRESHOLDS.notSetLandingShare ? 'CHECK' : 'OK', `landing page (not set) ${share(n, all)} of sessions`);
  }

  if (events.error) line('ERROR', 'events: ' + events.error);
  else {
    const names = events.rows.map(r => r.d[0]);
    line('·', `${names.length} distinct event names; top: ${events.rows.slice(0, 12).map(r => `${r.d[0]} ${fmt(r.m[0])}`).join(', ')}`);
    const long = names.filter(n => n.length > 40);
    if (long.length) line('CHECK', `event names over 40 characters: ${long.join(', ')}`);
    const odd = names.filter(n => /[A-Z\s-]/.test(n));
    if (odd.length) line('CHECK', `event names that aren't snake_case: ${odd.slice(0, 15).join(', ')}${odd.length > 15 ? ` and ${odd.length - 15} more` : ''}`);
    const twins = Object.values(names.reduce((m, n) => ((m[n.toLowerCase().replace(/[^a-z0-9]/g, '')] ||= []).push(n), m), {})).filter(g => g.length > 1);
    if (twins.length) line('CHECK', `possible duplicate events: ${twins.map(g => g.join(' / ')).join('; ')}`);
    const enhancedOn = new Set(streamDetails.flatMap(s => s.enhanced.data?.streamEnabled ? Object.keys(ENHANCED_OVERLAP).filter(f => s.enhanced.data[f + 'Enabled']) : []));
    const overlap = names.filter(n => !ENHANCED_EVENTS.has(n) && [...enhancedOn].some(f => ENHANCED_OVERLAP[f].test(n)));
    if (overlap.length) line('CHECK', `custom events that may duplicate enhanced measurement: ${overlap.join(', ')}`);
    if (names.includes('purchase')) {
      const missing = ECOMMERCE_EVENTS.filter(e => !names.includes(e));
      line(missing.length ? 'CHECK' : 'OK', missing.length ? `ecommerce events missing: ${missing.join(', ')}` : 'all recommended ecommerce events present');
    }
    flags(events);
  }

  if (sandboxEvents.error) line('ERROR', 'pixel-sandbox pages: ' + sandboxEvents.error);
  else if (sandboxEvents.rows.length) {
    const totals = new Map((events.rows || []).map(r => [r.d[0], r.m[0]]));
    const byEvent = {}, byPixel = {};
    for (const r of sandboxEvents.rows) {
      byEvent[r.d[1]] = (byEvent[r.d[1]] || 0) + r.m[0];
      const px = r.d[0].match(/\/(custom|app)\/web-pixel-(\d+)/);
      const key = px ? `${px[1]} pixel ${px[2]}` : 'unidentified pixel';
      byPixel[key] = (byPixel[key] || 0) + r.m[0];
    }
    const rows = Object.entries(byEvent).map(([name, n]) => ({ name, n, of: totals.get(name) }));
    const shown = rows.filter(r => r.of && r.n / r.of >= 0.25).map(r => `${r.name} ${share(r.n, r.of)}`);
    const starts = rows.filter(r => r.name === 'session_start' || r.name === 'first_visit').map(r => `${fmt(r.n)} ${r.name}`);
    const pixels = Object.entries(byPixel).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} (${fmt(v)})`).join(', ');
    line('CHECK', `${fmt(sum(sandboxEvents.rows, 0))} events recorded with a Shopify pixel sandbox as the page, so a Customer Events pixel isn't setting page_location; from ${pixels}${shown.length ? `; share of each event: ${shown.join(', ')}` : ''}${starts.length ? `; it also started ${starts.join(' and ')}` : ''}`);
    flags(sandboxEvents);
  } else line('OK', 'no events recorded with a pixel-sandbox page');

  if (purchases.error) line('ERROR', 'purchases: ' + purchases.error);
  else if (purchases.rows.length) {
    const rows = purchases.rows;
    const noId = rows.filter(r => r.d[0] === '(not set)' || r.d[0] === '');
    const withId = rows.filter(r => !noId.includes(r));
    const dup = withId.filter(r => r.m[0] > 1);
    const zero = withId.filter(r => r.m[1] <= 0);
    line('·', `purchase events ${fmt(sum(rows, 0))}, distinct transaction IDs ${fmt(withId.length)}`);
    line(dup.length ? 'CHECK' : 'OK', dup.length ? `${fmt(dup.length)} transaction IDs sent more than once (${fmt(sum(dup, 0) - dup.length)} extra purchase events)` : 'no transaction ID sent twice');
    if (noId.length) line('CHECK', `${fmt(sum(noId, 0))} purchase events with no transaction ID`);
    if (zero.length) line('CHECK', `${fmt(zero.length)} transactions with zero or negative revenue`);
    flags(purchases);
  }

  if (piiUrls.error || tokenUrls.error) line('ERROR', 'PII in URLs: ' + (piiUrls.error || tokenUrls.error));
  else {
    const pii = [], tokens = [];
    for (const r of [...piiUrls.rows, ...tokenUrls.rows]) {
      let u;
      try { u = new URL(r.d[0], 'https://x.invalid'); } catch { continue; }
      const why = [], tok = [];
      if (EMAIL.test(decodeSafe(u.pathname))) why.push('email in the path');
      for (const [k, v] of u.searchParams) {
        if (EMAIL.test(v)) why.push(`email in ${k}=`);
        else if (TOKEN_KEY.test(k) && v.length >= 12) tok.push(`${k}=`);
        else if (PII_KEY.test(k) && v && !ID_SHAPED.test(v)) why.push(`${k}=`);
      }
      if (why.length) pii.push({ url: r.d[0], views: r.m[0], why });
      if (tok.length) tokens.push({ url: r.d[0], views: r.m[0], why: tok });
    }
    const unique = hits => [...new Map(hits.map(h => [h.url, h])).values()];
    const describe = hits => `${fmt(hits.reduce((a, h) => a + h.views, 0))} page views across ${fmt(hits.length)} URLs; ${Object.entries(count(hits.flatMap(h => [...new Set(h.why)]))).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} (${v} URLs)`).join(', ')}`;
    if (pii.length) line('CHECK', `personal data in page URLs: ${describe(unique(pii))}`);
    else line('OK', 'no email addresses or personal-data parameters in page URLs');
    if (tokens.length) line('CHECK', `access tokens in page URLs: ${describe(unique(tokens))}`);
    flags(piiUrls);
    flags(tokenUrls);
  }
}

function flags(r) {
  const f = [r.meta?.subjectToThresholding && 'thresholded', r.meta?.dataLossFromOtherRow && 'rows lost to (other)', r.meta?.samplingMetadatas?.length && 'sampled', r.rowCount > r.rows.length && `only ${fmt(r.rows.length)} of ${fmt(r.rowCount)} rows returned`].filter(Boolean);
  if (f.length) line('CHECK', `numbers above are incomplete: ${f.join(', ')}`);
}

async function report(name, body) {
  const res = await call(name, `https://analyticsdata.googleapis.com/v1beta/${P}:runReport`, {
    ...body,
    dateRanges: [dateRange],
    dimensions: body.dimensions.map(name => ({ name })),
    metrics: body.metrics.map(name => ({ name })),
  });
  if (res.error) return res;
  return {
    rows: (res.data.rows || []).map(r => ({ d: r.dimensionValues.map(v => v.value), m: r.metricValues.map(v => Number(v.value)) })),
    rowCount: res.data.rowCount || 0,
    meta: res.data.metadata || {},
    ...(res.data.totals?.[0]?.metricValues && { totals: res.data.totals[0].metricValues.map(v => Number(v.value)) }),
  };
}

function list(data, ...keys) {
  for (const k of keys) if (data && Array.isArray(data[k])) return data[k];
  return [];
}
function sum(rows, i) { return rows.reduce((a, r) => a + r.m[i], 0); }
function ymd(s) { return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`; }
function isoDate(d) { return `${d.year}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`; }
function decodeSafe(s) { try { return decodeURIComponent(s); } catch { return s; } }
