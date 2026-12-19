#!/usr/bin/env node
// Checks a site's old addresses, from the Wayback Machine and any list you pass, against the live site.
//
//   node url-history.mjs <origin> [--since 2025-01-01] [--extra <file>] [--redirects <file>] [--current <crawl.json>] [--skip <regex>]
//                        [--rate 2] [--out <dir>] [--save <dir> | --fixtures <dir>]

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createFetcher, createOutput, fmt, parseArgs, plural, share } from '../../../shared/scripts/lib.mjs';
import { allowed, disp, isPageLike, norm, parseRobots, rulesFor } from './parse.mjs';

const THRESHOLD = 95;
const SKIP = /\/wpm@|\/cdn\/|\/\.well-known\//;
let idf;
const STOP = new Set(['the', 'a', 'an', 'and', 'or', 'of', 'to', 'for', 'in', 'on', 'with', 'w', 'is', 'your', 'our', 'how', 'why', 'what', 'products', 'collections', 'pages', 'blogs', 'news']);

const a = parseArgs(process.argv.slice(2), { rate: '2' });
if (!a._[0]) {
  console.error('usage: url-history.mjs <origin> [--since YYYY-MM-DD] [--extra <file>] [--current <crawl.json>] [--rate 2] [--out <dir>] [--save <dir> | --fixtures <dir>]');
  process.exit(2);
}
const origin = new URL(/^https?:/.test(a._[0]) ? a._[0] : 'https://' + a._[0]).origin;
const host = new URL(origin).hostname.replace(/^www\./, '');
const since = (a.since || new Date(Date.now() - 548 * 864e5).toISOString().slice(0, 10)).replace(/-/g, '');
const { get, errors } = createFetcher({ fixtures: a.fixtures, save: a.save, rate: Number(a.rate), backoff: 10000, retries: 3 });
const { section, line, finish } = createOutput();
const d = u => disp(u, origin);

console.log(`Old addresses of ${origin}, since ${since.slice(0, 4)}-${since.slice(4, 6)}-${since.slice(6)}`);

const robotsRes = await get(origin + '/robots.txt');
const { rules } = rulesFor(parseRobots(robotsRes.status === 200 ? robotsRes.text : ''));
const old = new Map();
const add = (url, source, ts) => {
  let u;
  try { u = new URL(url, origin); } catch { return; }
  if (u.hostname.replace(/^www\./, '') !== host) return;
  const key = norm(origin + u.pathname);
  if (!isPageLike(key) || SKIP.test(u.pathname) || (a.skip && new RegExp(a.skip).test(u.pathname)) || (rules.length && !allowed(rules, key))) return;
  const o = old.get(key) || { url: key, sources: new Set(), first: null, last: null };
  o.sources.add(source);
  if (ts) { o.first = !o.first || ts < o.first ? ts : o.first; o.last = !o.last || ts > o.last ? ts : o.last; }
  old.set(key, o);
};

section('Sources');
const cdx = `https://web.archive.org/cdx/search/cdx?url=${host}&matchType=domain&output=json&fl=original,timestamp&filter=statuscode:200&filter=mimetype:text/html&from=${since}&limit=100000`;
const w = await get(cdx, { name: 'wayback-cdx', valid: r => r.status === 200 && /^\s*\[/.test(r.text) });
if (w.error) line('ERROR', `Wayback Machine: ${w.error}. Its outages are common; rerun later. Until then the history is unknown, not empty.`);
else {
  const rows = JSON.parse(w.text || '[]').slice(1);
  rows.forEach(([u, ts]) => add(u, 'wayback', ts));
  line('OK', `Wayback Machine: ${plural(rows.length, 'capture')} since ${since.slice(0, 4)}`);
}
for (const [flag, source] of [['extra', 'list'], ['redirects', 'redirects']]) {
  if (!a[flag]) continue;
  const lines = readFileSync(a[flag], 'utf8').split('\n').map(s => s.trim()).filter(s => s && !s.startsWith('#'));
  lines.forEach(u => add(u.split(/[\s,]/)[0], source));
  line('OK', `--${flag} ${a[flag]}: ${plural(lines.length, 'line')}`);
}
line('·', `${plural(old.size, 'distinct page address', 'distinct page addresses')} after dropping robots-blocked paths, files, and query strings`);

const current = new Map();
if (a.current) {
  const crawl = JSON.parse(readFileSync(a.current, 'utf8'));
  for (const p of crawl.pages) if (p.status === 200 && p.hops.length === 1 && p.parsed && !/noindex/.test(p.parsed.robots || '') && (!p.parsed.canonicals[0] || norm(p.parsed.canonicals[0]) === norm(p.url))) current.set(norm(p.url), p);
  line('·', `${plural(current.size, 'live page')} from ${a.current}, indexable and their own canonical, used to skip known-good addresses and suggest targets`);
} else line('·', 'no --current crawl.json, so every address is fetched and no targets are suggested');

section('Checking');
const results = [];
for (const o of [...old.values()].sort((x, y) => x.url.localeCompare(y.url))) {
  if (current.has(o.url)) { results.push({ ...o, status: 200, hops: [{ url: o.url, status: 200 }] }); continue; }
  results.push({ ...o, ...(await follow(o.url)) });
}
const ok = results.filter(r => r.status === 200 && r.hops.length === 1);
const redirected = results.filter(r => r.status === 200 && r.hops.length > 1);
const dead = results.filter(r => !r.error && r.status !== 200);
line('·', `${fmt(ok.length)} still load, ${fmt(redirected.length)} redirect to a working page, ${fmt(dead.length)} don't work`);
for (const source of ['wayback', 'list', 'redirects']) {
  const rs = results.filter(r => r.sources.has(source) && !r.error);
  if (rs.length) line('·', `  from ${source === 'list' ? '--extra' : source === 'redirects' ? '--redirects' : 'the Wayback Machine'}: ${fmt(rs.length)} checked, ${fmt(rs.filter(r => ok.includes(r)).length)} load, ${fmt(rs.filter(r => redirected.includes(r)).length)} redirect to a working page, ${fmt(rs.filter(r => dead.includes(r)).length)} don't work`);
}
const unfired = results.filter(r => r.sources.has('redirects') && ok.includes(r));
if (unfired.length) line('·', `${plural(unfired.length, 'redirect')} from --redirects never fire, because the old address still loads (Shopify only redirects addresses that would 404): ${unfired.slice(0, 5).map(r => d(r.url)).join(', ')}${unfired.length > 5 ? ', …' : ''}`);

section("Addresses that don't work");
for (const [status, group] of groupBy(dead, r => String(r.status))) {
  line('CHECK', `${plural(group.length, 'address', 'addresses')} end in ${status}${group.some(r => r.hops.length > 1) ? ' (some after a redirect)' : ''}`);
  for (const r of group) {
    const s = suggest(r.url);
    const via = r.hops.length > 1 ? `  redirects to ${d(r.hops.at(-1).url)}, which is gone` : '';
    const from = [...r.sources].filter(x => x !== 'wayback').map(x => (x === 'list' ? '--extra' : '--redirects')).join(', ');
    line('·', `  ${d(r.url)}${r.last ? `  last captured live ${r.last.slice(0, 4)}-${r.last.slice(4, 6)}-${r.last.slice(6, 8)}` : ''}${from ? `  (${from})` : ''}${via}  →  ${s ? `${d(s.url)} (${s.why})` : 'no close match'}`);
  }
}
if (!dead.length) line('OK', 'every old address loads or redirects to a working page');

section('Redirects');
const long = redirected.filter(r => r.hops.length > 2);
list('CHECK', long, 'old addresses take more than one redirect', r => `${d(r.url)} → ${r.hops.slice(1).map(h => `${d(h.url)} (${h.status})`).join(' → ')}`);
const temp = redirected.filter(r => r.hops.slice(0, -1).some(h => h.status === 302 || h.status === 307));
list('CHECK', temp, 'old addresses redirect with a temporary (302/307) redirect', r => `${d(r.url)} → ${d(r.hops.at(-1).url)}`);
line('·', `${plural(redirected.length - long.length, 'address', 'addresses')} redirect in one step`);

for (const e of errors.slice(0, 20)) line('ERROR', e.replace(/^https?:\/\/[^/]+/, ''));
if (errors.length > 20) line('ERROR', `and ${errors.length - 20} more`);
section('Bars (paste into the report as written)');
const counted = results.filter(r => !r.error && (r.sources.has('wayback') || r.sources.has('list')));
const working = counted.filter(r => r.status === 200).length;
if (counted.length) line('·', `Old addresses that still work: ${share(working, counted.length).replace('.0%', '%')} (${fmt(working)} of ${fmt(counted.length)}; --redirects sources left out) (healthy at ${THRESHOLD}%)`);

if (a.out) {
  mkdirSync(a.out, { recursive: true });
  const data = results.map(r => ({ ...r, sources: [...r.sources], hops: r.hops?.map(h => ({ ...h, url: d(h.url) })), suggestion: r.status === 200 ? null : suggest(r.url) }));
  writeFileSync(join(a.out, 'url-history.json'), JSON.stringify({ origin, since, checked: new Date().toISOString(), results: data }, null, 1));
  line('·', `wrote ${join(a.out, 'url-history.json')}`);
}
finish(errors);

async function follow(url) {
  const hops = [];
  let cur = url, r;
  for (let i = 0; i < 6; i++) {
    r = await get(cur);
    if (r.error) return { error: r.error, hops };
    hops.push({ url: cur, status: r.status });
    if (r.status >= 300 && r.status < 400 && r.location) {
      cur = new URL(r.location, cur).href;
      if (new URL(cur).hostname.replace(/^www\./, '') !== host) { hops.push({ url: cur, status: 'another site' }); return { status: 'another site', hops }; }
      continue;
    }
    return { status: r.status, hops };
  }
  return { status: 'redirect loop', hops };
}

function words(url) {
  const segs = new URL(url).pathname.split('/').filter(Boolean);
  return new Set((segs.at(-1) || '').toLowerCase().split(/[-_]+/).filter(w => w && !STOP.has(w) && !/^\d+$/.test(w)));
}

function suggest(url) {
  if (!current.size) return null;
  const segs = u => new URL(u).pathname.split('/').filter(Boolean);
  const handle = segs(url).at(-1), kind = segs(url)[0];
  const same = [...current.keys()].filter(c => c !== url && segs(c).at(-1) === handle);
  if (same.length) return { url: same.sort((x, y) => segs(x).length - segs(y).length)[0], why: 'same handle' };
  if (!idf) {
    const df = new Map();
    for (const c of current.keys()) for (const w of words(c)) df.set(w, (df.get(w) || 0) + 1);
    idf = w => Math.log((current.size + 1) / ((df.get(w) || 0) + 1));
  }
  const weight = ws => [...ws].reduce((n, w) => n + idf(w), 0);
  const mine = words(url);
  let best = null;
  for (const c of current.keys()) {
    const theirs = words(c);
    const shared = new Set([...mine].filter(x => theirs.has(x)));
    const score = weight(shared) / (weight(new Set([...mine, ...theirs])) || 1) + (segs(c)[0] === kind ? 0.05 : 0);
    if (!best || score > best.score) best = { url: c, score };
  }
  return best && best.score >= 0.35 ? { url: best.url, why: `similar words, ${best.score.toFixed(2)}` } : null;
}

function groupBy(xs, f) { const m = new Map(); for (const x of xs) { const k = f(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return [...m.entries()].sort((x, y) => y[1].length - x[1].length); }
function list(tag, xs, what, fmtOne) {
  if (!xs.length) return;
  line(tag, `${fmt(xs.length)} ${what}`);
  xs.slice(0, 20).forEach(x => line('·', '  ' + fmtOne(x)));
  if (xs.length > 20) line('·', `  and ${fmt(xs.length - 20)} more (url-history.json has them all)`);
}
