#!/usr/bin/env node
// Crawls a site the way a search engine finds it, one request at a time, and obeys robots.txt.
//
//   node crawl.mjs <origin> [--max 600] [--rate 2] [--out <dir>] [--save <dir> | --fixtures <dir>]
//   node crawl.mjs <origin> --inventory

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createFetcher, createOutput, fmt, parseArgs, plural, share } from '../../../shared/scripts/lib.mjs';
import { allowed, checkProducts, disp, isPageLike, norm, parsePage, parseRobots, pathOf, rulesFor, shape, sitemapLocs, typesOf } from './parse.mjs';

const THRESHOLDS = { sitemap: 100, titles: 95, descriptions: 90, products: 100 };
const TITLE_MAX = 60, TITLE_MIN = 15, DESC_MAX = 160, DESC_MIN = 50, THIN_WORDS = 150, SHOW = 10;
const CHALLENGE = /Just a moment\.\.\.|cf-chl|challenge-platform|Attention Required! \| Cloudflare/i;

const a = parseArgs(process.argv.slice(2), { max: '600', rate: '2' });
if (!a._[0]) {
  console.error('usage: crawl.mjs <origin> [--max 600] [--rate 2] [--out <dir>] [--save <dir> | --fixtures <dir>] [--inventory]');
  process.exit(2);
}
const origin = new URL(/^https?:/.test(a._[0]) ? a._[0] : 'https://' + a._[0]).origin;
const host = new URL(origin).hostname;
const { get, errors } = createFetcher({ fixtures: a.fixtures, save: a.save, rate: Number(a.rate) });
const { section, line, finish } = createOutput();
const max = Number(a.max);
const pages = new Map();
const d = u => disp(u, origin);
let fetched = 0, capped = 0;

console.log(`SEO crawl of ${origin}`);

section('robots.txt');
const robotsRes = await get(origin + '/robots.txt');
const robots = parseRobots(robotsRes.status === 200 ? robotsRes.text : '');
const { agent, rules } = rulesFor(robots);
if (robotsRes.error) line('ERROR', robotsRes.error);
else if (robotsRes.status !== 200) line('·', `robots.txt answered ${robotsRes.status}; everything is crawlable`);
else {
  line('OK', `${plural(robots.groups.length, 'group')}; ${plural(rules.length, 'rule')} apply to ${agent === '*' ? 'every crawler (no Googlebot group)' : 'Googlebot'}`);
  line('·', `disallowed: ${rules.filter(r => !r.allow).map(r => r.path).join('  ')}`);
  if (rules.some(r => !r.allow && r.path === '/') && !rules.some(r => r.allow)) line('CHECK', `robots.txt disallows the whole site for ${agent === '*' ? 'every crawler' : 'Googlebot'}`);
  for (const g of robots.groups.filter(g => g.rules.some(r => !r.allow && r.path === '/'))) line('·', `blocked entirely: ${g.agents.join(', ')}`);
}

section('Sitemaps');
const sitemapUrls = new Set();
const sitemapQueue = robots.sitemaps.length ? [...robots.sitemaps] : [origin + '/sitemap.xml'];
if (!robots.sitemaps.length) line('CHECK', 'robots.txt names no sitemap; tried /sitemap.xml');
const seenSitemaps = new Set();
while (sitemapQueue.length) {
  const sm = sitemapQueue.shift();
  if (seenSitemaps.has(sm) || seenSitemaps.size > 200) continue;
  seenSitemaps.add(sm);
  const r = await get(sm);
  const name = pathOf(sm);
  if (r.error) { line('ERROR', `${name}: ${r.error}`); continue; }
  if (r.status !== 200) { line('CHECK', `${name} answered ${r.status}`); continue; }
  const { kind, locs } = sitemapLocs(r.text);
  if (kind === 'index') { line('OK', `${name}: index of ${plural(locs.length, 'sitemap')}`); sitemapQueue.push(...locs); }
  else if (kind === 'urlset') {
    const own = locs.filter(u => { try { return new URL(u).hostname === host; } catch { return false; } });
    line(own.length === locs.length ? 'OK' : 'CHECK', `${name}: ${plural(locs.length, 'URL')}${own.length === locs.length ? '' : `, ${locs.length - own.length} on another host`}`);
    own.forEach(u => sitemapUrls.add(norm(u)));
  } else line('CHECK', `${name}: not a sitemap format (${r.contentType || 'no content type'})`);
}
line('·', `${plural(sitemapUrls.size, 'unique URL')} across the sitemaps`);

section('Homepage');
const home = await visit(origin + '/', 'home');
if (home.error) line('ERROR', home.error);
else {
  const text = home.text || '';
  if (CHALLENGE.test(text) && home.status >= 400) {
    line('ERROR', `the homepage answered ${home.status} with a bot challenge; plain HTTP can't crawl this site. Run the template pass in Chrome and report the site-wide checks as not run.`);
    finish([...errors, 'bot challenge']);
  }
  line(home.status === 200 && home.hops.length === 1 ? 'OK' : 'CHECK', `${home.status}${home.hops.length > 1 ? ' after ' + chain(home) : ''}`);
  const tells = [/cdn\.shopify\.com|Shopify\.theme/.test(text) && 'Shopify', /data-page=/.test(text) && 'Inertia (data-page)', /requirejs|Magento_/.test(text) && 'Magento', /wp-content|wp-includes/.test(text) && 'WordPress', /hs-scripts|hubspot/i.test(text) && 'HubSpot'].filter(Boolean);
  line('·', `platform tells: ${tells.join(', ') || 'none'}`);
  const theme = text.match(/Shopify\.theme\s*=\s*(\{[^;]*?\})/);
  if (theme) line('·', `Shopify.theme ${theme[1].replace(/\s+/g, ' ').slice(0, 160)}`);
}

if (a.inventory) finish(errors);

process.stderr.write(`crawling ${sitemapUrls.size} sitemap URLs\n`);
for (const u of sitemapUrls) await visit(u, 'sitemap');
const linkTargets = new Map();
for (const p of [...pages.values()]) for (const l of p.links || []) {
  if (new URL(l).hostname !== host || !isPageLike(l)) continue;
  const k = norm(l);
  if (!linkTargets.has(k)) linkTargets.set(k, new Set());
  linkTargets.get(k).add(p.url);
}
const unfetchedLinks = [...linkTargets.keys()].filter(k => !pages.has(k));
process.stderr.write(`checking ${unfetchedLinks.length} linked URLs not in the sitemaps\n`);
for (const u of unfetchedLinks) await visit(u, 'link');
for (const p of [...pages.values()]) for (const c of p.parsed?.canonicals || []) if (c && new URL(c).hostname === host && !pages.has(norm(c))) await visit(c, 'canonical');

const all = [...pages.values()];
const isHtml = p => p.status === 200 && /html/i.test(p.contentType || '') && p.parsed;
const noindex = p => /noindex|none/.test(p.parsed?.robots || '') || /noindex|none/i.test(p.xRobots || '');
const canonicalOf = p => (p.parsed?.canonicals[0] ? norm(p.parsed.canonicals[0]) : null);
const selfCanonical = p => !canonicalOf(p) || canonicalOf(p) === norm(p.final);
const indexable = all.filter(p => isHtml(p) && p.hops.length === 1 && !noindex(p) && selfCanonical(p) && p.robotsAllowed !== false);
const sm = all.filter(p => p.sources.has('sitemap'));

section('Sitemap URLs');
const smBlocked = sm.filter(p => p.robotsAllowed === false);
const smRedirect = sm.filter(p => !p.error && p.hops.length > 1);
const smBroken = sm.filter(p => !p.error && p.robotsAllowed !== false && p.hops.length === 1 && p.status !== 200);
const smNoindex = sm.filter(p => isHtml(p) && noindex(p));
const smCanon = sm.filter(p => isHtml(p) && p.hops.length === 1 && !selfCanonical(p));
const smClean = sm.filter(p => indexable.includes(p));
const smNotPages = sm.filter(p => p.status === 200 && p.hops.length === 1 && !/html/i.test(p.contentType || ''));
line('·', `${fmt(sm.length)} in the sitemaps, ${fmt(smClean.length)} load directly and are indexable and their own canonical`);
list('CHECK', smBlocked, 'sitemap URLs are blocked by robots.txt', p => pathOf(p.url));
list('CHECK', smBroken, 'sitemap URLs answer with an error', p => `${pathOf(p.url)} (${p.status})`);
list('CHECK', smRedirect, 'sitemap URLs redirect', p => `${pathOf(p.url)} → ${chain(p)}`);
list('CHECK', smNoindex, 'sitemap URLs are marked noindex', p => `${pathOf(p.url)} (${p.parsed.robots || p.xRobots})`);
list('CHECK', smCanon, 'sitemap URLs name another page as canonical', p => `${pathOf(p.url)} → ${pathOf(canonicalOf(p))}`);
list('·', smNotPages, "sitemap URLs aren't web pages and are left out of the bar", p => `${pathOf(p.url)} (${p.contentType})`);
const missingFromSitemap = indexable.filter(p => !p.sources.has('sitemap') && p.sources.has('link'));
list('·', missingFromSitemap, 'indexable pages are linked but missing from the sitemaps', p => pathOf(p.url));

section('Internal links');
const targets = [...linkTargets.entries()].map(([k, from]) => ({ p: pages.get(k), from })).filter(t => t.p);
const skipped = [...linkTargets.keys()].filter(k => pages.get(k)?.robotsAllowed === false);
line('·', `${fmt(linkTargets.size)} distinct internal link targets; ${fmt(skipped.length)} blocked by robots.txt and not fetched`);
for (const [s, n] of tally(skipped.map(shape))) line('·', `blocked by robots.txt: ${s} (${n})`);
const brokenLinks = targets.filter(t => !t.p.error && t.p.robotsAllowed !== false && t.p.status >= 400);
const httpLinks = targets.filter(t => new URL(t.p.url).protocol === 'http:');
const redirLinks = targets.filter(t => !t.p.error && t.p.hops.length > 1 && !t.p.offsite && !httpLinks.includes(t));
const offsiteLinks = targets.filter(t => t.p.offsite);
const nonCanonLinks = targets.filter(t => isHtml(t.p) && t.p.hops.length === 1 && !selfCanonical(t.p));
list('CHECK', brokenLinks, 'link targets answer with an error', t => `${d(t.p.url)} (${t.p.status}), linked from ${plural(t.from.size, 'page')}, e.g., ${d([...t.from][0])}`);
list('CHECK', redirLinks, 'link targets redirect within the site', t => `${d(t.p.url)} → ${chain(t.p)}, linked from ${plural(t.from.size, 'page')}`);
if (httpLinks.length) line('CHECK', `${plural(httpLinks.length, 'internal link target')} use http:// and redirect, linked from ${plural(new Set(httpLinks.flatMap(t => [...t.from])).size, 'page')}; e.g., ${d(httpLinks[0].p.url)} → ${chain(httpLinks[0].p)}`);
list('·', offsiteLinks, 'link targets redirect to another site (usually sign-in; not a finding on their own)', t => `${d(t.p.url)} → ${chain(t.p)}, linked from ${plural(t.from.size, 'page')}`);
for (const [s, group] of groupBy(nonCanonLinks, t => shape(t.p.url))) {
  const sources = new Set(group.flatMap(t => [...t.from]));
  line('CHECK', `${plural(group.length, 'link target')} shaped ${s} name another page as canonical, linked from ${plural(sources.size, 'page')}; e.g., ${pathOf(group[0].p.url)} → ${pathOf(canonicalOf(group[0].p))}`);
}

section('Titles and descriptions (indexable pages)');
const titled = indexable.filter(p => p.parsed.title);
const titleDupes = dupes(indexable, p => p.parsed.title);
const descDupes = dupes(indexable, p => p.parsed.description);
list('CHECK', indexable.filter(p => !p.parsed.title), 'pages have no title', p => pathOf(p.url));
list('CHECK', indexable.filter(p => p.parsed.titleCount > 1), 'pages have more than one title element', p => pathOf(p.url));
for (const [t, ps] of titleDupes.slice(0, SHOW)) line('CHECK', `title shared by ${ps.length} pages: "${t}" (${ps.slice(0, 3).map(p => pathOf(p.url)).join(', ')}${ps.length > 3 ? ', …' : ''})`);
lengths('title', titled.map(p => [p, p.parsed.title.length]), TITLE_MIN, TITLE_MAX);
list('CHECK', indexable.filter(p => !p.parsed.description), 'pages have no meta description', p => pathOf(p.url));
list('CHECK', indexable.filter(p => p.parsed.descriptionCount > 1), 'pages have more than one meta description', p => pathOf(p.url));
for (const [d, ps] of descDupes.slice(0, SHOW)) line('CHECK', `description shared by ${ps.length} pages: "${d.slice(0, 80)}${d.length > 80 ? '…' : ''}" (${ps.slice(0, 3).map(p => pathOf(p.url)).join(', ')}${ps.length > 3 ? ', …' : ''})`);
lengths('description', indexable.filter(p => p.parsed.description).map(p => [p, p.parsed.description.length]), DESC_MIN, DESC_MAX);

section('Headings (indexable pages; inert <template> content excluded)');
const noH1 = indexable.filter(p => !p.parsed.h1.length);
const multiH1 = indexable.filter(p => p.parsed.h1.length > 1);
const imgH1 = indexable.filter(p => p.parsed.h1.length && p.parsed.h1.every(h => !h.text));
bucket('CHECK', noH1, 'have no H1');
for (const [s, ps] of groupBy(multiH1, p => shape(p.url))) line('CHECK', `${plural(ps.length, 'page')} shaped ${s} have more than one H1; e.g., ${pathOf(ps[0].url)}: ${ps[0].parsed.h1.map(h => `"${h.text || 'image: ' + (h.imgAlt || 'no alt')}"`).join(', ')}`);
for (const [s, ps] of groupBy(imgH1, p => shape(p.url))) line('CHECK', `${plural(ps.length, 'page')} shaped ${s} have only an image in their H1 (alt "${ps[0].parsed.h1[0].imgAlt || ''}")`);
const tmplH1 = indexable.filter(p => p.parsed.h1InTemplates);
if (tmplH1.length) line('·', `${plural(tmplH1.length, 'page')} carry an extra H1 inside inert <template> content (${[...new Set(tmplH1.map(p => shape(p.url)))].join(', ')}); not rendered, not a finding`);

section('Structured data (indexable pages)');
for (const [s, ps] of groupBy(indexable, p => shape(p.url))) {
  const types = tally(ps.flatMap(p => [...new Set(p.parsed.jsonld.flatMap(b => b.items.flatMap(typesOf)))]));
  const micro = tally(ps.flatMap(p => p.parsed.microdata));
  line('·', `${s} (${ps.length}): ${types.length ? types.map(([t, n]) => `${t} ${n}`).join(', ') : 'no JSON-LD'}${micro.length ? `; microdata ${micro.map(([t, n]) => `${t} ${n}`).join(', ')}` : ''}`);
}
list('CHECK', indexable.filter(p => p.parsed.jsonld.some(b => b.error)), 'pages have JSON-LD that does not parse', p => `${pathOf(p.url)}: ${p.parsed.jsonld.find(b => b.error).error}`);
const homePage = pages.get(norm(origin + '/'));
if (homePage?.parsed) {
  const t = homePage.parsed.jsonld.flatMap(b => b.items.flatMap(typesOf));
  if (!t.some(x => /Organization|Store|LocalBusiness/.test(x))) line(homePage.parsed.microdata.includes('Organization') ? '·' : 'CHECK', `the homepage has no Organization JSON-LD${homePage.parsed.microdata.includes('Organization') ? ' (Organization microdata is present)' : ''}`);
  if (!t.includes('WebSite')) line('CHECK', 'the homepage has no WebSite JSON-LD, which is where Google reads the site name');
}
const productPages = indexable.map(p => ({ p, check: checkProducts(p.parsed.jsonld.flatMap(b => b.items)) })).filter(x => x.check);
const complete = productPages.filter(x => x.check.complete);
if (productPages.length) {
  line(complete.length === productPages.length ? 'OK' : 'CHECK', `${fmt(complete.length)} of ${plural(productPages.length, 'product page')} have the product data Google requires (name, image, price, currency)`);
  for (const [m, n] of tally(productPages.flatMap(x => x.check.missing))) line('CHECK', `missing ${m} on ${plural(n, 'product page')}`);
  for (const [m, n] of tally(productPages.flatMap(x => x.check.recommended))) line('·', `recommended ${m} absent on ${plural(n, 'product page')}`);
} else line('·', 'no Product or ProductGroup JSON-LD on any indexable page');
const crumbShapes = groupBy(indexable.filter(p => p.url !== homePage?.url), p => shape(p.url));
for (const [s, ps] of crumbShapes) {
  const n = ps.filter(p => p.parsed.jsonld.some(b => b.items.some(i => typesOf(i).includes('BreadcrumbList')))).length;
  if (n < ps.length && ps.length >= 3) line('·', `${s}: BreadcrumbList on ${n} of ${ps.length}`);
}

section('Search and share previews (indexable pages)');
bucket('CHECK', indexable.filter(p => !p.parsed.og.image), 'have no og:image');
bucket('CHECK', indexable.filter(p => /^http:/i.test(p.parsed.og.image || '')), 'give og:image over http:');
bucket('CHECK', indexable.filter(p => !p.parsed.twitter.card && !p.parsed.nonstandardSocial.length), 'have no twitter:card');
const xNames = indexable.filter(p => p.parsed.nonstandardSocial.length);
if (xNames.length) line('CHECK', `${plural(xNames.length, 'page')} use meta names X doesn't read (${[...new Set(xNames.flatMap(p => p.parsed.nonstandardSocial))].join(', ')}) in place of twitter:*`);
bucket('CHECK', indexable.filter(p => !p.parsed.lang), 'have no lang on <html>');
const hre = indexable.filter(p => p.parsed.hreflang.length);
line('·', hre.length ? `${plural(hre.length, 'page')} carry hreflang (${[...new Set(hre.flatMap(p => p.parsed.hreflang.map(h => h.lang)))].join(', ')})` : 'no hreflang on any page');

section('Content (indexable pages, server HTML)');
const thin = indexable.filter(p => p.parsed.words < THIN_WORDS);
bucket('·', thin, `have under ${THIN_WORDS} words in the server HTML (navigation included)`);
const noAlt = indexable.filter(p => p.parsed.imgsNoAlt);
if (noAlt.length) line('·', `${plural(noAlt.reduce((n, p) => n + p.parsed.imgsNoAlt, 0), 'image')} with no alt attribute across ${plural(noAlt.length, 'page')}`);
const pagesNext = indexable.filter(p => p.parsed.next || p.parsed.prev);
line('·', `${plural(pagesNext.length, 'page')} declare rel next/prev`);

section('Bars (paste into the report as written)');
const bar = (label, n, total, key) => total && line('·', `${label}: ${share(n, total).replace('.0%', '%')} (${fmt(n)} of ${fmt(total)}) (healthy at ${THRESHOLDS[key]}%)`);
bar('Sitemap pages that load cleanly', smClean.length, sm.filter(p => !p.error && !smNotPages.includes(p)).length, 'sitemap');
bar('Pages with a title of their own', indexable.filter(p => p.parsed.title && !titleDupes.some(([, ps]) => ps.includes(p))).length, indexable.length, 'titles');
bar('Pages with a description of their own', indexable.filter(p => p.parsed.description && !descDupes.some(([, ps]) => ps.includes(p))).length, indexable.length, 'descriptions');
bar('Product pages with complete product data', complete.length, productPages.length, 'products');

section('Crawl');
line('·', `${fmt(fetched)} requests; ${fmt(all.filter(p => p.robotsAllowed !== false).length)} URLs checked, ${fmt(indexable.length)} indexable`);
for (const e of errors.slice(0, 20)) line('ERROR', e.replace(/^https?:\/\/[^/]+/, ''));
if (errors.length > 20) line('ERROR', `and ${errors.length - 20} more`);
if (capped) line('CHECK', `the --max ${max} cap stopped ${plural(capped, 'URL')} from being checked; rerun with a higher --max for a full picture`);
if (a.out) {
  mkdirSync(a.out, { recursive: true });
  const data = all.map(({ text, sources, links, hops, ...p }) => ({ ...p, hops: hops.map(h => ({ ...h, url: d(h.url) })), sources: [...sources], linkCount: links?.length || 0, links: links?.filter(l => new URL(l).hostname === host).map(pathOf) }));
  writeFileSync(join(a.out, 'crawl.json'), JSON.stringify({ origin, crawled: new Date().toISOString(), robots, sitemapUrls: [...sitemapUrls], pages: data }, null, 1));
  line('·', `wrote ${join(a.out, 'crawl.json')}`);
}
finish(errors);

async function visit(url, source) {
  const key = norm(url);
  if (pages.has(key)) { pages.get(key).sources.add(source); return pages.get(key); }
  const p = { url: key, sources: new Set([source]), hops: [] };
  pages.set(key, p);
  if (rules.length && !allowed(rules, key)) { p.robotsAllowed = false; return p; }
  if (fetched >= max) { capped++; p.error = 'not checked: --max reached'; return p; }
  let cur = key, r;
  for (let i = 0; i < 6; i++) {
    r = await get(cur);
    fetched++;
    if (fetched % 25 === 0) process.stderr.write(`  ${fetched} requests\n`);
    if (r.error) { p.error = r.error; return p; }
    p.hops.push({ url: cur, status: r.status });
    if (r.status >= 300 && r.status < 400 && r.location) {
      cur = new URL(r.location, cur).href;
      if (new URL(cur).hostname !== host) { p.hops.push({ url: cur, status: 'another site' }); p.offsite = true; break; }
      continue;
    }
    break;
  }
  Object.assign(p, { status: r.status, final: cur, contentType: r.contentType, xRobots: r.xRobots, text: source === 'home' ? r.text : undefined });
  if (p.offsite) p.status = 'another site';
  else if (r.status >= 300 && r.status < 400) p.status = 'redirect loop';
  if (r.status === 200 && /html/i.test(r.contentType || '')) {
    p.parsed = parsePage(r.text, cur);
    p.links = p.parsed.links;
    delete p.parsed.links;
  }
  return p;
}

function chain(p) { return p.hops.slice(1).map(h => `${d(h.url)} (${h.status})`).join(' → '); }
function tally(xs) { return Object.entries(xs.reduce((m, x) => ((m[x] = (m[x] || 0) + 1), m), {})).sort((x, y) => y[1] - x[1]); }
function groupBy(xs, f) { const m = new Map(); for (const x of xs) { const k = f(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return [...m.entries()].sort((x, y) => y[1].length - x[1].length); }
function dupes(ps, f) { return groupBy(ps.filter(f), p => f(p).trim().toLowerCase()).filter(([, g]) => g.length > 1).map(([, g]) => [f(g[0]), g]); }
function list(tag, xs, what, fmtOne) {
  if (!xs.length) return;
  line(tag, `${fmt(xs.length)} ${what}`);
  xs.slice(0, SHOW).forEach(x => line('·', '  ' + fmtOne(x)));
  if (xs.length > SHOW) line('·', `  and ${fmt(xs.length - SHOW)} more (crawl.json has them all)`);
}
function bucket(tag, ps, what) {
  const groups = groupBy(ps, p => shape(p.url));
  if (groups.length > 3) return ps.length && line(tag, `${fmt(ps.length)} of ${fmt(indexable.length)} indexable pages ${what} (${groups.map(([s, g]) => `${s} ${g.length}`).join(', ')}); e.g., ${pathOf(ps[0].url)}`);
  for (const [s, g] of groups) line(tag, `${plural(g.length, 'page')} shaped ${s} ${what}; e.g., ${pathOf(g[0].url)}`);
}
function lengths(what, pairs, min, maxLen) {
  const long = pairs.filter(([, n]) => n > maxLen), short = pairs.filter(([, n]) => n < min);
  for (const [s, g] of groupBy(long, ([p]) => shape(p.url))) line('CHECK', `${plural(g.length, what)} over ${maxLen} characters on pages shaped ${s}; longest ${Math.max(...g.map(([, n]) => n))} (${pathOf(g.sort((x, y) => y[1] - x[1])[0][0].url)})`);
  for (const [s, g] of groupBy(short, ([p]) => shape(p.url))) line('CHECK', `${plural(g.length, what)} under ${min} characters on pages shaped ${s}; e.g., ${pathOf(g[0][0].url)} (${g[0][1]})`);
}
