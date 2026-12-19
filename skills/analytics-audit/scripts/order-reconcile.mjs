#!/usr/bin/env node
// Pass 1b: match GA4 purchases to the store's own orders, one order at a time.
//
//   node order-reconcile.mjs <property-id> <orders.csv> --start YYYY-MM-DD --end YYYY-MM-DD
//                            [--platform shopify] [--save <dir> | --fixtures <dir>]
//
// The orders file is customer data: read it in place, and print only totals and order numbers.

import { readFileSync } from 'node:fs';
import { createClient, createOutput, fmt, parseArgs, plural, share } from '../../../shared/scripts/lib.mjs';

const PLATFORMS = {
  shopify: {
    id: 'Name', altId: 'Id', created: 'Created at', total: 'Total', subtotal: 'Subtotal', taxes: 'Taxes', shipping: 'Shipping',
    discount: 'Discount Amount', cancelled: 'Cancelled at',
    channel: o => o.Source === 'web' ? (/(^|,\s*)Subscription First Order(\s*,|$)/.test(o.Tags || '') ? 'web: subscription first order' : 'web: one-time') : o.Source || '(blank)',
    browserChannels: ['web: one-time', 'web: subscription first order'],
  },
};

const args = parseArgs(process.argv.slice(2), { platform: 'shopify' });
const [property, csvPath] = args._;
if (!property || !csvPath || !args.start || !args.end) {
  console.error('usage: order-reconcile.mjs <property-id> <orders.csv> --start YYYY-MM-DD --end YYYY-MM-DD [--platform shopify] [--save dir | --fixtures dir]');
  process.exit(2);
}
const map = PLATFORMS[args.platform];
if (!map) {
  console.error(`unknown platform ${args.platform}; known: ${Object.keys(PLATFORMS).join(', ')}`);
  process.exit(2);
}
const P = 'properties/' + property.replace(/^properties\//, '');
const { call, errors } = createClient(args);
const { section, line, finish } = createOutput();

const orders = groupOrders(parseCsv(readFileSync(csvPath, 'utf8')), map);
const inWindow = orders.filter(o => o.date >= args.start && o.date <= args.end);
const offsets = [...new Set(inWindow.map(o => o.offset).filter(Boolean))];

const [prop, ga4] = await Promise.all([
  call('admin-property', `https://analyticsadmin.googleapis.com/v1beta/${P}`),
  call('report-transactions', `https://analyticsdata.googleapis.com/v1beta/${P}:runReport`, {
    dateRanges: [{ startDate: args.start, endDate: args.end }],
    dimensions: [{ name: 'transactionId' }, { name: 'sessionDefaultChannelGroup' }, { name: 'sessionSourceMedium' }],
    metrics: [{ name: 'eventCount' }, { name: 'purchaseRevenue' }],
    dimensionFilter: { filter: { fieldName: 'eventName', stringFilter: { value: 'purchase' } } },
    limit: 250000,
  }),
]);

console.log(`Orders against GA4 ${P}, ${args.start} to ${args.end}`);
console.log(`  ${plural(orders.length, 'order')} in the export, ${fmt(inWindow.length)} created in the window`);
if (prop.data) {
  const tzOffset = offsetFor(prop.data.timeZone, args.start);
  const mismatch = offsets.length && !offsets.every(o => o === tzOffset);
  line(mismatch ? 'CHECK' : 'OK', `export time offsets ${offsets.join(', ') || 'none found'}, property ${prop.data.timeZone} (${tzOffset})${mismatch ? '; days start at different hours, so daily counts won\'t line up exactly' : ''}`);
} else line('ERROR', 'property: ' + prop.error);

if (ga4.error) {
  line('ERROR', 'GA4 purchases: ' + ga4.error);
  finish(errors);
}
const txns = new Map();
for (const r of ga4.data.rows || []) {
  const id = r.dimensionValues[0].value;
  const t = txns.get(id) || { events: 0, revenue: 0, channel: r.dimensionValues[1].value, source: r.dimensionValues[2].value };
  t.events += Number(r.metricValues[0].value);
  t.revenue += Number(r.metricValues[1].value);
  txns.set(id, t);
}
if ((ga4.data.rowCount || 0) > (ga4.data.rows || []).length) line('CHECK', `only ${fmt((ga4.data.rows || []).length)} of ${fmt(ga4.data.rowCount)} GA4 rows returned`);
const meta = ga4.data.metadata || {};
if (meta.subjectToThresholding || meta.dataLossFromOtherRow) line('CHECK', 'GA4 numbers are incomplete: ' + [meta.subjectToThresholding && 'thresholded', meta.dataLossFromOtherRow && 'rows lost to (other)'].filter(Boolean).join(', '));

const norm = s => String(s || '').trim().replace(/^#/, '');
const keyed = key => new Map(inWindow.map(o => [norm(o.row[key]), o]));
const candidates = [map.id, map.altId].filter(Boolean).map(key => ({ key, byId: keyed(key) }));
for (const c of candidates) c.hits = [...txns.keys()].filter(id => c.byId.has(norm(id))).length;
const best = candidates.sort((a, b) => b.hits - a.hits)[0];
const noId = [...txns.keys()].filter(id => id === '(not set)' || id === '');
line(best.hits ? '·' : 'CHECK', `GA4 transaction IDs match the export's "${best.key}" column (${fmt(best.hits)} of ${fmt(txns.size)})${best.hits ? '' : '; no column matched, so nothing below can be trusted'}`);
if (noId.length) line('CHECK', `${fmt(noId.reduce((a, id) => a + txns.get(id).events, 0))} GA4 purchases with no transaction ID`);

section('By sales channel');
const channels = new Map();
for (const o of inWindow) {
  const ch = map.channel(o.row);
  const c = channels.get(ch) || { orders: 0, matched: 0, revenue: 0, events: 0, sources: {} };
  c.orders++;
  const t = txns.get(norm(o.row[best.key])) || txns.get('#' + norm(o.row[best.key]));
  if (t) {
    c.matched++;
    c.events += t.events;
    c.revenue += t.revenue;
    const src = `${t.channel} (${t.source})`;
    c.sources[src] = (c.sources[src] || 0) + 1;
  }
  channels.set(ch, c);
}
const width = Math.max(...[...channels.keys()].map(k => k.length), 12);
console.log(`  ${'channel'.padEnd(width)}  ${'orders'.padStart(7)}  ${'in GA4'.padStart(7)}  ${'share'.padStart(6)}  GA4 revenue`);
for (const [ch, c] of [...channels].sort((a, b) => b[1].orders - a[1].orders)) {
  console.log(`  ${ch.padEnd(width)}  ${fmt(c.orders).padStart(7)}  ${fmt(c.matched).padStart(7)}  ${share(c.matched, c.orders).padStart(6)}  ${fmt(c.revenue, 2)}`);
}
const browser = map.browserChannels.map(ch => channels.get(ch)).filter(Boolean);
const bOrders = browser.reduce((a, c) => a + c.orders, 0), bMatched = browser.reduce((a, c) => a + c.matched, 0);
const offSite = [...channels].filter(([ch, c]) => !map.browserChannels.includes(ch) && c.matched);
const dupOrders = [...channels.values()].reduce((a, c) => a + c.events - c.matched, 0);

section('What it means');
if (bOrders) {
  const rate = bMatched / bOrders;
  line(rate < 0.7 ? 'CHECK' : '·', `${share(bMatched, bOrders)} of website orders reached GA4${rate >= 0.98 ? '; near-complete, which browser tracking alone never reaches (ad blockers, declined consent), so purchases are probably sent from the server' : rate >= 0.7 ? '; in the usual range for browser tracking' : '; low even for browser tracking'}`);
}
for (const [ch, c] of offSite) line('CHECK', `${plural(c.matched, 'order')} from "${ch}", a channel other than the website's own checkout, ${c.matched === 1 ? 'is' : 'are'} counted as website purchases (${fmt(c.revenue, 2)} revenue), credited to ${Object.entries(c.sources).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([s, n]) => `${s} ${n}`).join(', ')}`);
line(dupOrders ? 'CHECK' : 'OK', dupOrders ? `${fmt(dupOrders)} extra purchase events for orders already counted` : 'every matched order was counted exactly once');
const unmatched = [...txns.keys()].filter(id => !noId.includes(id) && !best.byId.has(norm(id)));
if (unmatched.length) {
  const outside = unmatched.filter(id => orders.some(o => norm(o.row[best.key]) === norm(id)));
  line(unmatched.length > 5 ? 'CHECK' : '·', `${plural(unmatched.length, 'GA4 transaction')} not among the window's orders${outside.length ? ` (${outside.length} created just outside the window)` : ''}: ${unmatched.slice(0, 8).join(', ')}${unmatched.length > 8 ? ', …' : ''}`);
}

section('Revenue basis');
const matched = inWindow.map(o => ({ o, t: txns.get(norm(o.row[best.key])) })).filter(x => x.t);
const num = (o, k) => Number(String(o.row[map[k]] || '0').replace(/[^0-9.-]/g, '')) || 0;
const bases = {
  'order total': o => num(o, 'total'),
  'total minus tax': o => num(o, 'total') - num(o, 'taxes'),
  'total minus tax and shipping': o => num(o, 'total') - num(o, 'taxes') - num(o, 'shipping'),
  subtotal: o => num(o, 'subtotal'),
  'subtotal plus shipping': o => num(o, 'subtotal') + num(o, 'shipping'),
};
const scored = Object.entries(bases).map(([k, f]) => ({ k, exact: matched.filter(x => Math.abs(x.t.revenue - f(x.o)) < 0.015).length })).sort((a, b) => b.exact - a.exact);
if (matched.length) line('·', `GA4 revenue equals the ${scored[0].k} on ${fmt(scored[0].exact)} of ${plural(matched.length, 'matched order')}${scored[1]?.exact ? `; next closest: ${scored[1].k} (${fmt(scored[1].exact)})` : ''}`);
const gaRev = matched.reduce((a, x) => a + x.t.revenue, 0);
line('·', `GA4 revenue on matched orders ${fmt(gaRev, 2)}; store ${scored[0]?.k || 'total'} on the same orders ${fmt(matched.reduce((a, x) => a + bases[scored[0]?.k || 'order total'](x.o), 0), 2)}`);

finish(errors);

function parseCsv(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += ch;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const header = rows.shift().map(h => h.replace(/^﻿/, ''));
  return rows.filter(r => r.length > 1).map(r => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ''])));
}

// Line-item exports repeat the order ID on every row but fill order-level fields only on the first.
function groupOrders(rows, m) {
  const byId = new Map();
  for (const r of rows) {
    const o = byId.get(r[m.id]) || {};
    for (const [k, v] of Object.entries(r)) if (v !== '' && !(k in o)) o[k] = v;
    byId.set(r[m.id], o);
  }
  return [...byId.values()].filter(o => o[m.created]).map(row => {
    const created = row[m.created];
    return { row, date: created.slice(0, 10), offset: (created.match(/[+-]\d{4}$/) || [])[0] };
  });
}

function offsetFor(timeZone, date) {
  const name = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' }).formatToParts(new Date(date + 'T12:00:00Z')).find(p => p.type === 'timeZoneName')?.value || '';
  const m = name.match(/GMT([+-])(\d{2}):(\d{2})/);
  return m ? `${m[1]}${m[2]}${m[3]}` : '+0000';
}
