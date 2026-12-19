#!/usr/bin/env node
// Pass 2: review what a GTM container is set up to send.
//
//   node gtm-container.mjs <GTM-XXXXXXX> [--export container.json | --published]
//                          [--save <dir> | --fixtures <dir>]
//
// Reads the live version through the Tag Manager API. --export reads a container exported from
// the GTM interface instead; --published parses the public gtm.js, for when the login has no access.

import { readFileSync } from 'node:fs';
import { count, createClient, createOutput, fmt, parseArgs, plural } from '../../../shared/scripts/lib.mjs';

const ALL_PAGES = '2147479553';
const TYPE_NAMES = {
  gaawe: 'GA4 event', googtag: 'Google tag', html: 'Custom HTML', img: 'Custom image', awct: 'Google Ads conversion',
  awud: 'Google Ads user-provided data', sp: 'Google Ads remarketing', gclidw: 'Conversion linker', baut: 'Microsoft UET',
  flc: 'Floodlight counter', fls: 'Floodlight sales', ua: 'Universal Analytics', gcs: 'Google consent', bzi: 'LinkedIn Insight',
  hjtc: 'Hotjar', pntr: 'Pinterest', twitter_website_tag: 'X (Twitter)', cegg: 'Crazy Egg', mf: 'Mouseflow', qpx: 'Quora pixel',
};
const GOOGLE_TYPES = new Set(['gaawe', 'googtag', 'awct', 'awud', 'sp', 'gclidw', 'flc', 'fls', 'ua', 'gcs']);
const LISTENER_FUNCTIONS = new Set(['__tg', '__cl', '__lcl', '__sdl', '__tl', '__fsl', '__ytl', '__evl', '__hl', '__jel']);
const IDS = /\b(GTM-[A-Z0-9]{4,9}|G-[A-Z0-9]{6,12}|GT-[A-Z0-9]{6,12}|AW-\d{6,12}|DC-\d{6,10}|UA-\d{4,10}-\d{1,4})\b/g;
const CONSENT_CALL = /\(\s*['"]consent['"]|\.(?:grant|revoke|hold)Consent\s*\(/;
const LOADS_A_SCRIPT = /\bsrc\s*=|\.js\b/i;
const URL_HOST = /['"](?:https?:)?\/\/([a-z0-9.-]+\.[a-z]{2,})[/'"?]/gi;

const args = parseArgs(process.argv.slice(2));
const publicId = args._[0];
if (!publicId && !args.export) {
  console.error('usage: gtm-container.mjs <GTM-XXXXXXX> [--export container.json | --published] [--save dir | --fixtures dir]');
  process.exit(2);
}
const { call, errors } = createClient({ fixtures: args.fixtures, save: args.save, auth: !args.published && !args.export });
const { section, line, finish } = createOutput();
const api = path => `https://tagmanager.googleapis.com/tagmanager/v2/${path}`;

if (args.export) {
  const j = JSON.parse(readFileSync(args.export, 'utf8'));
  reviewVersion(j.containerVersion || j, { source: `export ${args.export}` });
} else if (args.published) {
  await reviewPublished(publicId);
} else {
  await reviewLive(publicId);
}
finish(errors);

async function reviewLive(id) {
  const accounts = await call('gtm-accounts', api('accounts'));
  if (accounts.error) {
    console.log(`GTM ${id}`);
    line('ERROR', 'accounts: ' + accounts.error);
    return;
  }
  let container;
  for (const a of accounts.data.account || []) {
    const cs = await call(`gtm-containers-${a.accountId}`, api(`${a.path}/containers`));
    container ||= (cs.data?.container || []).find(c => c.publicId === id);
  }
  if (!container) {
    console.log(`GTM ${id}`);
    line('CHECK', `this login can't read ${id} through the API (${plural((accounts.data.account || []).length, 'account')} visible). Ask for Read access, or rerun with --published for a partial review.`);
    return;
  }
  const [live, workspaces, headers] = await Promise.all([
    call('gtm-live', api(`${container.path}/versions:live`)),
    call('gtm-workspaces', api(`${container.path}/workspaces`)),
    call('gtm-version-headers', api(`${container.path}/version_headers`)),
  ]);
  if (live.error) {
    console.log(`GTM ${id}`);
    line('ERROR', 'live version: ' + live.error);
    return;
  }
  const statuses = await Promise.all((workspaces.data?.workspace || []).map(w => call(`gtm-workspace-${w.workspaceId}-status`, api(`${w.path}/status`)).then(s => ({ w, s }))));
  reviewVersion(live.data, { source: 'API, live version', container, workspaces, statuses, headers });
}

function reviewVersion(v, ctx) {
  const tags = v.tag || [], triggers = v.trigger || [], variables = v.variable || [], templates = v.customTemplate || [];
  const c = v.container || ctx.container || {};
  const changed = v.fingerprint ? new Date(Number(v.fingerprint)).toISOString().slice(0, 10) : 'unknown';
  console.log(`GTM ${c.publicId || publicId || ''} — ${c.name || 'container'} (${ctx.source})`);
  console.log(`  live version ${v.containerVersionId || '?'}${v.name ? ` "${v.name}"` : ''}, last changed ${changed}; ${plural(tags.length, 'tag')}, ${plural(triggers.length, 'trigger')}, ${plural(variables.length, 'variable')}, ${plural(templates.length, 'custom template')}`);

  const varByName = new Map(variables.map(x => [x.name, x]));
  const templateName = new Map(templates.map(t => [`cvt_${t.containerId}_${t.templateId}`, t.name]));
  const typeName = t => TYPE_NAMES[t] || templateName.get(t) || t;
  const trigName = new Map(triggers.map(t => [t.triggerId, t.name]));
  trigName.set(ALL_PAGES, 'All Pages');
  const resolve = s => String(s ?? '').replace(/\{\{([^}]+)\}\}/g, (m, name) => {
    const x = varByName.get(name);
    const val = x?.type === 'c' ? param(x, 'value') : null;
    return val ? `${val} (via {{${name}}})` : m;
  });
  const active = tags.filter(t => !t.paused);

  section('Tags');
  line('·', 'by type: ' + Object.entries(count(tags.map(t => typeName(t.type)))).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', '));

  const googleTags = active.filter(t => t.type === 'googtag');
  for (const t of googleTags) line('·', `Google tag "${t.name}" sends to ${resolve(param(t, 'tagId'))}, fires on ${t.firingTriggerId?.map(i => trigName.get(i) || i).join(', ') || 'nothing'}`);
  const ga4Ids = new Set([
    ...googleTags.map(t => resolve(param(t, 'tagId'))).filter(x => /G-/.test(x)).map(x => x.match(/G-[A-Z0-9]+/)[0]),
    ...active.filter(t => t.type === 'gaawe').map(t => resolve(param(t, 'measurementIdOverride') || param(t, 'measurementId'))).filter(x => /G-/.test(x)).map(x => x.match(/G-[A-Z0-9]+/)[0]),
  ]);
  line(ga4Ids.size > 1 ? 'CHECK' : '·', `GA4 measurement IDs sent to: ${[...ga4Ids].join(', ') || 'none resolved (IDs come from non-constant variables)'}`);

  const ua = [
    ...tags.filter(t => t.type === 'ua').map(t => `tag "${t.name}"`),
    ...variables.filter(x => x.type === 'gas').map(x => `variable "${x.name}" (${[...strings(x).join(' ').matchAll(IDS)].map(m => m[0]).filter(i => i.startsWith('UA-')).join(', ') || 'no ID'})`),
  ];
  const uaElsewhere = [...tags, ...variables].filter(x => x.type !== 'ua' && x.type !== 'gas' && strings(x).some(s => /UA-\d{4,10}-\d/.test(s))).map(x => `"${x.name}"`);
  if (ua.length || uaElsewhere.length) line('CHECK', `Universal Analytics leftovers (UA stopped collecting in 2023): ${[...ua, ...uaElsewhere].join(', ')}`);
  else line('OK', 'no Universal Analytics leftovers');

  const paused = tags.filter(t => t.paused);
  if (paused.length) line('CHECK', `${plural(paused.length, 'paused tag')}: ${paused.map(t => `"${t.name}" (${typeName(t.type)})`).join(', ')}`);
  const orphanTags = active.filter(t => !(t.firingTriggerId || []).length && !isSequenced(t, tags));
  if (orphanTags.length) line('CHECK', `${plural(orphanTags.length, 'tag')} with no firing trigger: ${orphanTags.map(t => `"${t.name}"`).join(', ')}`);

  const dupes = Object.values(active.filter(t => t.type === 'gaawe').reduce((m, t) => {
    const key = `${resolve(param(t, 'eventName'))}|${[...(t.firingTriggerId || [])].sort().join(',')}`;
    (m[key] ||= []).push(t);
    return m;
  }, {})).filter(g => g.length > 1);
  if (dupes.length) line('CHECK', `GA4 event tags that send the same event on the same trigger: ${dupes.map(g => `${resolve(param(g[0], 'eventName'))} (${g.map(t => `"${t.name}"`).join(', ')})`).join('; ')}`);
  else line('OK', 'no two GA4 event tags send the same event on the same trigger');

  const eventsSent = [...new Set(active.filter(t => t.type === 'gaawe').map(t => resolve(param(t, 'eventName'))))];
  line('·', `GA4 events the container sends (${eventsSent.length}): ${eventsSent.join(', ')}`);

  section('Consent');
  const consentOf = t => t.consentSettings?.consentStatus || 'notSet';
  const byStatus = count(active.map(consentOf));
  line('·', `consent settings on active tags: ${Object.entries(byStatus).map(([k, n]) => `${k === 'needed' ? 'requires consent' : k === 'notNeeded' ? 'no extra consent needed' : 'not set'} ${n}`).join(', ')}`);
  const passers = active.filter(t => passesConsent(param(t, 'html')));
  if (passers.length) line('·', `tags that pass the consent choice along, so they have to run without it: ${passers.map(t => `"${t.name}"`).join(', ')}`);
  const unguarded = active.filter(t => consentOf(t) === 'notSet' && !GOOGLE_TYPES.has(t.type) && !passers.includes(t));
  if (unguarded.length) line('CHECK', `non-Google tags with no consent setting: ${unguarded.map(t => `"${t.name}" (${typeName(t.type)})`).join(', ')}`);
  else line('OK', 'every non-Google tag has a consent setting');
  const notNeeded = active.filter(t => consentOf(t) === 'notNeeded' && !GOOGLE_TYPES.has(t.type) && !passers.includes(t));
  if (notNeeded.length) line('CHECK', `non-Google tags marked as needing no extra consent: ${notNeeded.map(t => `"${t.name}" (${typeName(t.type)})`).join(', ')}`);
  const required = count(active.filter(t => consentOf(t) === 'needed').flatMap(t => (t.consentSettings.consentType?.list || []).map(x => x.value)));
  if (Object.keys(required).length) line('·', `consent types required: ${Object.entries(required).map(([k, n]) => `${k} ${n}`).join(', ')}`);

  section('Custom HTML');
  const html = active.filter(t => t.type === 'html');
  if (!html.length) line('OK', 'no active Custom HTML tags');
  else {
    const hosts = count(html.flatMap(t => [...new Set([...String(param(t, 'html') || '').matchAll(URL_HOST)].map(m => m[1].toLowerCase()))]));
    const onAll = html.filter(t => (t.firingTriggerId || []).includes(ALL_PAGES));
    const docWrite = html.filter(t => /document\.write/.test(param(t, 'html') || ''));
    line('CHECK', `${plural(html.length, 'active Custom HTML tag')}${onAll.length ? `, ${onAll.length} on All Pages` : ''}; each runs arbitrary script and needs a person to read it`);
    if (Object.keys(hosts).length) line('·', 'hosts they reference: ' + Object.entries(hosts).sort((a, b) => b[1] - a[1]).map(([h, n]) => `${h}${n > 1 ? ` ×${n}` : ''}`).join(', '));
    if (docWrite.length) line('CHECK', `document.write in ${docWrite.map(t => `"${t.name}"`).join(', ')}`);
    line('·', 'names: ' + html.map(t => `"${t.name}"`).join(', '));
  }

  section('Triggers and variables');
  const timers = triggers.filter(t => t.type === 'timer');
  for (const t of timers) {
    const interval = Number(resolve(t.interval?.value));
    const limit = resolve(t.limit?.value);
    const users = active.filter(x => (x.firingTriggerId || []).includes(t.triggerId)).map(x => `"${x.name}"`);
    line(!users.length || interval <= 5000 ? 'CHECK' : '·', `timer "${t.name}" every ${interval ? fmt(interval) + ' ms' : resolve(t.interval?.value) || '?'}, limit ${limit || 'none'}, used by ${users.join(', ') || 'no tag, so it only adds events to the dataLayer'}`);
  }
  const referenced = new Set(tags.flatMap(t => [...(t.firingTriggerId || []), ...(t.blockingTriggerId || [])]));
  for (const g of triggers.filter(t => t.type === 'triggerGroup' && referenced.has(t.triggerId))) {
    for (const ref of param(g, 'triggerIds') || []) referenced.add(ref.value);
  }
  const unusedTriggers = triggers.filter(t => !referenced.has(t.triggerId));
  const unusedGroups = unusedTriggers.filter(t => t.type === 'triggerGroup');
  const unusedOther = unusedTriggers.filter(t => t.type !== 'triggerGroup');
  const names = list => `${list.slice(0, 12).map(t => `"${t.name}"`).join(', ')}${list.length > 12 ? `, and ${list.length - 12} more` : ''}`;
  line(unusedTriggers.length ? 'CHECK' : 'OK', `${fmt(unusedTriggers.length)} of ${plural(triggers.length, 'trigger')} fire no tag${unusedGroups.length ? `, including ${plural(unusedGroups.length, 'trigger group')} that no tag uses` : ''}${unusedOther.length ? `; the others: ${names(unusedOther)}` : ''}`);
  const refText = [...tags, ...triggers, ...variables, ...(v.client || []), ...(v.transformation || [])].map(x => ({ id: x.variableId, text: strings(x).join('\n') }));
  const unusedVars = variables.filter(x => !refText.some(r => r.id !== x.variableId && r.text.includes(`{{${x.name}}}`)));
  line(unusedVars.length ? 'CHECK' : 'OK', `${plural(unusedVars.length, 'variable')} referenced nowhere${unusedVars.length ? `: ${unusedVars.slice(0, 12).map(x => `"${x.name}"`).join(', ')}${unusedVars.length > 12 ? `, and ${unusedVars.length - 12} more` : ''}` : ''}`);
  if (templates.length) line('·', 'custom templates: ' + templates.map(t => `"${t.name}"${t.galleryReference ? ' (gallery)' : ' (custom code)'}`).join(', '));

  if (ctx.workspaces || ctx.headers) {
    section('Publishing');
    if (ctx.workspaces?.error) line('ERROR', 'workspaces: ' + ctx.workspaces.error);
    for (const { w, s } of ctx.statuses || []) {
      if (s.error) line('ERROR', `workspace "${w.name}": ${s.error}`);
      else {
        const changes = s.data.workspaceChange || [];
        const conflicts = s.data.mergeConflict || [];
        const what = count(changes.map(ch => Object.keys(ch).find(k => k !== 'changeStatus') || 'entity'));
        line(changes.length ? 'CHECK' : '·', `workspace "${w.name}": ${changes.length ? `${plural(changes.length, 'unpublished change')} (${Object.entries(what).map(([k, n]) => `${n} ${k}`).join(', ')})` : 'no unpublished changes'}${conflicts.length ? `, ${plural(conflicts.length, 'merge conflict')}` : ''}`);
      }
    }
    if (ctx.headers?.error) line('ERROR', 'version history: ' + ctx.headers.error);
    else if (ctx.headers) {
      const hs = (ctx.headers.data.containerVersionHeader || []).filter(h => !h.deleted);
      const newest = hs.reduce((m, h) => Math.max(m, Number(h.containerVersionId)), 0);
      const liveId = Number(v.containerVersionId);
      line(newest > liveId ? 'CHECK' : '·', `${plural(hs.length, 'saved version')}; live is ${liveId}${newest > liveId ? `, but version ${newest} is newer and was never published` : ', the newest'}`);
    }
  }
}

async function reviewPublished(id) {
  const res = await call('gtm-published', `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(id)}`, null, { raw: true });
  console.log(`GTM ${id} (published gtm.js; a partial review, since compiled containers carry no names)`);
  if (res.error) return line('ERROR', 'gtm.js: ' + res.error);
  const r = extractResource(res.data);
  if (!r) return line('ERROR', 'could not find the container data in gtm.js');
  const tags = r.tags.filter(t => !LISTENER_FUNCTIONS.has(t.function));
  line('·', `version ${r.version}; ${plural(tags.length, 'tag')}, ${plural(r.macros.length, 'variable')}`);
  section('Tags');
  line('·', 'by type: ' + Object.entries(count(tags.map(t => TYPE_NAMES[t.function.replace(/^__/, '')] || t.function.replace(/^__/, '')))).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', '));
  const ids = count([...JSON.stringify(r).matchAll(IDS)].map(m => m[0]));
  line('·', 'IDs in the container: ' + Object.keys(ids).join(', '));
  const ua = Object.keys(ids).filter(i => i.startsWith('UA-'));
  line(ua.length ? 'CHECK' : 'OK', ua.length ? `Universal Analytics leftovers: ${ua.join(', ')}` : 'no Universal Analytics leftovers');
  const paused = tags.filter(t => t.function === '__paused').length;
  if (paused) line('CHECK', `${plural(paused, 'paused tag')}`);
  const html = tags.filter(t => t.function === '__html');
  if (html.length) {
    const hosts = count(html.flatMap(t => [...new Set([...String(t.vtp_html || '').matchAll(URL_HOST)].map(m => m[1].toLowerCase()))]));
    line('CHECK', `${plural(html.length, 'Custom HTML tag')}; hosts they reference: ${Object.keys(hosts).join(', ') || 'none found'}`);
  }
  const noConsent = tags.filter(t => t.function !== '__paused' && !GOOGLE_TYPES.has(t.function.replace(/^__/, '')) && !t.consent && !passesConsent(t.vtp_html));
  line(noConsent.length ? 'CHECK' : 'OK', noConsent.length ? `${plural(noConsent.length, 'non-Google tag')} with no consent requirement compiled in` : 'every non-Google tag has a consent requirement compiled in');
  for (const t of r.tags.filter(t => t.function === '__tl')) line(Number(t.vtp_interval) <= 5000 ? 'CHECK' : '·', `timer every ${t.vtp_interval} ms, limit ${t.vtp_limit || 'none'}`);
}

function extractResource(js) {
  const i = js.indexOf('var data = ');
  if (i < 0) return null;
  const start = js.indexOf('{', i);
  let depth = 0, inStr = false, quote = '', esc = false;
  for (let k = start; k < js.length; k++) {
    const ch = js[k];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === quote) inStr = false;
      continue;
    }
    if (ch === '"' || ch === "'") { inStr = true; quote = ch; }
    else if (ch === '{') depth++;
    else if (ch === '}' && --depth === 0) {
      try { return JSON.parse(js.slice(start, k + 1)).resource; } catch { return null; }
    }
  }
  return null;
}

// A pixel's own snippet can call the consent API too, so a tag that loads a script doesn't count.
function passesConsent(html) {
  return typeof html === 'string' && CONSENT_CALL.test(html) && !LOADS_A_SCRIPT.test(html);
}

function param(entity, key) {
  const p = (entity.parameter || []).find(x => x.key === key);
  return p ? p.value ?? p.list ?? p.map : undefined;
}

function strings(x, out = []) {
  if (typeof x === 'string') out.push(x);
  else if (Array.isArray(x)) for (const y of x) strings(y, out);
  else if (x && typeof x === 'object') for (const [k, y] of Object.entries(x)) if (k !== 'name' && k !== 'notes') strings(y, out);
  return out;
}

function isSequenced(t, tags) {
  return tags.some(o => [...(o.setupTag || []), ...(o.teardownTag || [])].some(s => s.tagName === t.name));
}
