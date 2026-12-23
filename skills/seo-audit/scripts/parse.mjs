// Dependency-free on purpose: the plugin has no install step, so no HTML parser from npm.

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', copy: '©', reg: '®', trade: '™' };

export function decode(s) {
  return String(s || '').replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
    if (e[0] === '#') return String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

const clean = s => decode(String(s || '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

export function attrs(tag) {
  const a = {};
  for (const m of [...tag.matchAll(/([^\s=<>"'/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)].slice(1)) a[m[1].toLowerCase()] = decode(m[2] ?? m[3] ?? m[4] ?? '');
  return a;
}

const tags = (html, name) => [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, 'gi'))].map(m => attrs(m[0]));

export function parsePage(html, url) {
  html = html.replace(/<!--[\s\S]*?-->/g, '');
  const jsonld = [];
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (!/ld\+json/i.test(attrs('<s' + m[1] + '>').type || '')) continue;
    try { jsonld.push({ items: flatten(JSON.parse(m[2].trim())) }); } catch (e) { jsonld.push({ error: e.message.slice(0, 120), items: [] }); }
  }
  const templates = html.match(/<template\b[\s\S]*?<\/template>/gi) || [];
  const live = html.replace(/<template\b[\s\S]*?<\/template>/gi, '');
  const headEnd = live.search(/<\/head>|<body\b/i);
  const head = (headEnd > 0 ? live.slice(0, headEnd) : live).replace(/<svg\b[\s\S]*?<\/svg>/gi, '');
  const metas = tags(head, 'meta');
  const meta = key => metas.filter(t => (t.name || t.property || '').toLowerCase() === key).map(t => t.content ?? '');
  const links = tags(head, 'link');
  const rel = r => links.filter(t => (t.rel || '').toLowerCase().split(/\s+/).includes(r));
  const h1 = [...live.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map(m => {
    const inner = m[1].replace(/<(style|script)\b[\s\S]*?<\/\1>/gi, '');
    return { text: clean(inner), imgAlt: tags(inner, 'img').map(t => t.alt || '').filter(Boolean)[0] || null };
  });
  const text = clean(live.replace(/<(script|style|noscript|svg|head)\b[\s\S]*?<\/\1>/gi, ' '));
  const imgs = tags(live, 'img');
  const base = url && new URL(url);
  const hrefs = [];
  for (const t of tags(live, 'a')) {
    if (!t.href || /^(#|mailto:|tel:|javascript:|sms:)/i.test(t.href)) continue;
    try { const u = new URL(t.href, base); u.hash = ''; if (/^https?:$/.test(u.protocol)) hrefs.push(u.href); } catch {}
  }
  const title = head.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  return {
    lang: attrs((html.match(/<html\b[^>]*>/i) || [''])[0]).lang || null,
    title: title ? clean(title[1]) : null,
    titleCount: (head.match(/<title\b/gi) || []).length,
    description: meta('description')[0] ?? null,
    descriptionCount: meta('description').length,
    robots: [...meta('robots'), ...meta('googlebot')].join(', ').toLowerCase() || null,
    canonicals: rel('canonical').map(t => t.href && new URL(t.href, base).href),
    hreflang: rel('alternate').filter(t => t.hreflang).map(t => ({ lang: t.hreflang, href: t.href })),
    next: rel('next').length > 0,
    prev: rel('prev').length > 0,
    og: { title: meta('og:title')[0] ?? null, description: meta('og:description')[0] ?? null, image: meta('og:image')[0] ?? null, type: meta('og:type')[0] ?? null, url: meta('og:url')[0] ?? null },
    twitter: { card: meta('twitter:card')[0] ?? null, title: meta('twitter:title')[0] ?? null, image: meta('twitter:image')[0] ?? null },
    nonstandardSocial: [...new Set(metas.map(t => t.name || '').filter(n => /^x:/i.test(n)))],
    h1,
    h1InTemplates: templates.reduce((n, t) => n + (t.match(/<h1\b/gi) || []).length, 0),
    jsonld,
    microdata: [...new Set([...live.matchAll(/itemtype\s*=\s*["']?([^"'\s>]+)/gi)].map(m => m[1].replace(/^https?:\/\/schema\.org\//i, '')))],
    words: text ? text.split(' ').length : 0,
    imgs: imgs.length,
    imgsNoAlt: imgs.filter(t => !('alt' in t)).length,
    links: [...new Set(hrefs)],
  };
}

export function flatten(j) {
  const out = [];
  const walk = x => {
    if (Array.isArray(x)) return x.forEach(walk);
    if (!x || typeof x !== 'object') return;
    if (x['@graph']) return walk(x['@graph']);
    out.push(x);
  };
  walk(j);
  return out;
}

export const typesOf = item => [].concat(item['@type'] || []).map(String);

const has = (o, ...keys) => keys.some(k => o[k] !== undefined && o[k] !== null && o[k] !== '' && !(Array.isArray(o[k]) && !o[k].length));
const asList = x => [].concat(x ?? []).filter(Boolean);

// Google's merchant listings require only name, image, and an offer with a price and currency.
export function checkProducts(items) {
  const candidates = [];
  for (const it of items) {
    const t = typesOf(it);
    if (t.includes('ProductGroup')) {
      const shared = { name: it.name, image: it.image, brand: it.brand, aggregateRating: it.aggregateRating, review: it.review };
      const variants = asList(it.hasVariant).filter(v => typeof v === 'object');
      if (!variants.length) candidates.push({ ...it, _group: true });
      for (const v of variants) candidates.push({ ...Object.fromEntries(Object.entries(shared).filter(([, x]) => x !== undefined)), ...v });
    } else if (t.includes('Product')) candidates.push(it);
  }
  if (!candidates.length) return null;
  const missing = new Set(), recommended = new Set();
  for (const p of candidates) {
    if (!has(p, 'name')) missing.add('name');
    if (!has(p, 'image')) missing.add('image');
    const offers = asList(p.offers);
    if (!offers.length) missing.add('offers');
    for (const o of offers) {
      const specs = asList(o.priceSpecification).filter(s => typeof s === 'object');
      if (!has(o, 'price', 'lowPrice') && !specs.some(s => has(s, 'price'))) missing.add('offers.price');
      if (!has(o, 'priceCurrency') && !specs.some(s => has(s, 'priceCurrency'))) missing.add('offers.priceCurrency');
      if (!has(o, 'availability')) recommended.add('offers.availability');
      if (!has(o, 'shippingDetails')) recommended.add('offers.shippingDetails');
      if (!has(o, 'hasMerchantReturnPolicy')) recommended.add('offers.hasMerchantReturnPolicy');
    }
    if (!has(p, 'brand')) recommended.add('brand');
    if (!has(p, 'description')) recommended.add('description');
    if (!has(p, 'gtin', 'gtin8', 'gtin12', 'gtin13', 'gtin14', 'mpn', 'isbn')) recommended.add('gtin or mpn');
    if (!has(p, 'sku')) recommended.add('sku');
    else if (/\s/.test(p.sku)) recommended.add('sku without spaces (the Rich Results Test calls a SKU with spaces invalid)');
    if (!has(p, 'aggregateRating', 'review')) recommended.add('aggregateRating or review');
  }
  return { products: candidates.length, complete: missing.size === 0, missing: [...missing], recommended: [...recommended] };
}

export function parseRobots(text) {
  const groups = [], sitemaps = [];
  let g = null, lastWasAgent = false;
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    const m = line.match(/^([\w-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1].toLowerCase(), val = m[2].trim();
    if (key === 'sitemap') { sitemaps.push(val); continue; }
    if (key === 'user-agent') {
      if (!lastWasAgent || !g) { g = { agents: [], rules: [] }; groups.push(g); }
      g.agents.push(val.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (g && (key === 'allow' || key === 'disallow') && val) g.rules.push({ allow: key === 'allow', path: val });
  }
  return { groups, sitemaps };
}

export function rulesFor(robots, agent = 'googlebot') {
  const specific = robots.groups.filter(g => g.agents.some(a => a !== '*' && agent.startsWith(a)));
  const chosen = specific.length ? specific : robots.groups.filter(g => g.agents.includes('*'));
  return { agent: specific.length ? agent : '*', rules: chosen.flatMap(g => g.rules) };
}

const patternCache = new Map();
function pattern(p) {
  if (!patternCache.has(p)) {
    const anchored = p.endsWith('$');
    const body = (anchored ? p.slice(0, -1) : p).split('*').map(s => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*');
    patternCache.set(p, new RegExp('^' + body + (anchored ? '$' : '')));
  }
  return patternCache.get(p);
}

export function allowed(rules, url) {
  const u = new URL(url);
  const path = u.pathname + u.search;
  let best = null;
  for (const r of rules) {
    if (!pattern(r.path).test(path)) continue;
    if (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow)) best = r;
  }
  return !best || best.allow;
}

export function sitemapLocs(xml) {
  const kind = /<sitemapindex\b/i.test(xml) ? 'index' : /<urlset\b/i.test(xml) ? 'urlset' : 'unknown';
  const locs = [...String(xml).matchAll(/<loc>\s*([\s\S]*?)\s*<\/loc>/gi)].map(m => decode(m[1].replace(/^<!\[CDATA\[|\]\]>$/g, '')).trim());
  return { kind, locs };
}

export function norm(url) {
  try {
    const u = new URL(url);
    u.hash = '';
    u.hostname = u.hostname.toLowerCase();
    if (u.pathname.length > 1) u.pathname = u.pathname.replace(/\/+$/, '');
    return u.href.replace(/%[0-9a-f]{2}/gi, m => m.toUpperCase());
  } catch { return url; }
}

const STRUCTURAL = new Set(['products', 'collections', 'pages', 'blogs', 'tagged', 'articles', 'category', 'categories', 'blog', 'product', 'tag']);

export function shape(url) {
  const u = new URL(url);
  const segs = u.pathname.split('/').filter(Boolean);
  if (!segs.length) return '/' + (u.search ? '?…' : '');
  return '/' + segs.map((s, i) => (i === 0 || STRUCTURAL.has(s.toLowerCase()) ? s : '*')).join('/') + (u.search ? '?…' : '');
}

export const pathOf = url => { try { const u = new URL(url); return u.pathname + u.search; } catch { return url; } };

// Long query strings carry session and auth tokens; never print them.
export function disp(url, origin) {
  try {
    const u = new URL(url);
    return (origin && u.origin === origin ? '' : `${u.protocol}//${u.host}`) + u.pathname + (u.search.length > 40 ? '?…' : u.search);
  } catch { return url; }
}

const SKIP_EXT = /\.(jpe?g|png|gif|webp|avif|svg|ico|pdf|zip|mp4|mov|webm|mp3|css|js|json|xml|txt|woff2?|ttf|eot)(\?|$)/i;
export const isPageLike = url => !SKIP_EXT.test(new URL(url).pathname);
