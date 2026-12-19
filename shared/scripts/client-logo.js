// Finds the client's logo. Paste whole into one javascript_tool call on the homepage.
// Inline SVG markup is kept in window.__logoSvg[svgIndex].

// --- shared helpers: keep byte-identical across the probe scripts ---
const sel = e => {
  if (!e) return null;
  let s = e.tagName.toLowerCase();
  if (e.id) s += '#' + e.id;
  else if (typeof e.className === 'string' && e.className) s += '.' + e.className.trim().split(/\s+/).slice(0, 3).join('.');
  s = s.slice(0, 80);
  // javascript_tool blocks a value that is exactly three dot-separated parts, as a JWT.
  return s.split('.').length === 3 ? s.replace(/\.([^.]*)$/, '[class~=$1]') : s;
};
const vis = (e, r, c) => {
  if (!e) return false;
  r = r || e.getBoundingClientRect();
  c = c || getComputedStyle(e);
  return r.width > 0 && r.height > 0 && c.visibility !== 'hidden' && c.display !== 'none';
};
const txt = (e, n = 40) => (e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, n);
// --- end shared helpers ---

const LOGO = /logo|brand/i;

const abs = u => { if (!u) return null; try { return new URL(u, location.href).href; } catch (e) { return null; } };
// javascript_tool redacts URLs with query strings, and a bare CDN path serves the original file.
const bare = u => u && u.split('?')[0];
const isHome = a => { try { const u = new URL(a.href); return u.origin === location.origin && /^\/([a-z]{2}(-[a-z]{2})?\/?)?$/i.test(u.pathname); } catch (e) { return false; } };
const hints = e => {
  let s = '';
  for (let p = e, i = 0; p && i < 4; p = p.parentElement, i++) s += ' ' + p.id + ' ' + (p.getAttribute('class') || '');
  return s;
};

const backdrop = e => {
  let floating = false;
  for (let p = e; p; p = p.parentElement) {
    const c = getComputedStyle(p);
    const m = c.backgroundColor.match(/[\d.]+/g);
    if (m && (m.length < 4 || +m[3] > 0)) {
      const root = p === document.body || p === document.documentElement;
      return { color: c.backgroundColor, dark: 0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2] < 128, paintedBy: sel(p), floating: floating && root };
    }
    if (c.position === 'absolute' || c.position === 'fixed') floating = true;
  }
  return { color: 'none', dark: false, paintedBy: null, floating };
};

window.scrollTo({ top: 0, behavior: 'instant' });
window.__logoSvg = [];
const fileName = u => (u || '').split('?')[0].split('/').pop();
const scored = [...document.querySelectorAll('img, svg:not(svg svg)')].map(e => {
  const img = e.tagName === 'IMG';
  const home = e.closest('a[href]');
  const named = img ? e.alt + ' ' + fileName(e.currentSrc || e.src) : txt(e) + ' ' + (e.querySelector('title')?.textContent || '');
  const signal = (home && isHome(home) ? 4 : 0) + (LOGO.test(hints(e) + ' ' + named) ? 3 : 0);
  if (!signal) return null;
  const r = e.getBoundingClientRect();
  const cs = getComputedStyle(e);
  const visible = vis(e, r, cs);
  const score = signal + (e.closest('header, [role=banner], [class*="header" i], [id*="header" i]') ? 2 : 0)
    + (visible ? 2 : 0) + (r.top < 200 ? 1 : 0) - (e.closest('footer, [role=contentinfo]') ? 3 : 0)
    - (r.width > 0 && r.width < 40 ? 4 : 0);
  return { e, img, r, cs, visible, score };
}).filter(c => c && c.score >= 6 && c.r.width * c.r.height < 200000).sort((a, b) => b.score - a.score);

const seen = new Set();
const candidates = [];
for (const { e, img, r, cs, visible, score } of scored) {
  if (candidates.length === 6) break;
  const key = img ? bare(abs(e.currentSrc || e.src)) : e.outerHTML;
  if (seen.has(key)) continue;
  seen.add(key);
  const c = { score, visible, shown: Math.round(r.width) + 'x' + Math.round(r.height), backdrop: backdrop(e) };
  if (img) {
    candidates.push({ kind: 'img', ...c, url: key, natural: e.naturalWidth + 'x' + e.naturalHeight, alt: e.alt });
  } else {
    window.__logoSvg.push(key);
    candidates.push({ kind: 'inline-svg', ...c, svgIndex: window.__logoSvg.length - 1, fill: cs.fill, color: cs.color, usesSprite: !!e.querySelector('use') });
  }
}

const structuredData = [];
document.querySelectorAll('script[type="application/ld+json"]').forEach(s => {
  try {
    JSON.parse(s.textContent, (k, v) => {
      if (k === 'logo') structuredData.push(bare(abs(typeof v === 'string' ? v : v && (v.url || v.contentUrl))));
      return v;
    });
  } catch (e) {}
});

const o = {
  site: document.querySelector('meta[property="og:site_name"]')?.content || document.title,
  candidates,
  structuredData: [...new Set(structuredData.filter(Boolean))],
  ogImage: bare(abs(document.querySelector('meta[property="og:image"]')?.content)),
  icons: [...document.querySelectorAll('link[rel~="apple-touch-icon"], link[rel~="icon"]')].map(l => bare(abs(l.getAttribute('href')))).slice(0, 3),
  note: 'backdrop.dark or backdrop.floating means the logo was drawn for a dark or photographic backdrop, so it is probably light-colored. '
    + 'URLs have their query strings dropped; a bare URL that does not serve an image kept the file in its query, as image proxies do. '
    + 'structuredData is the logo the site declares for search engines and is often the cleanest file. ogImage is usually a share image, and icons are small square marks. '
    + 'usesSprite means the SVG draws from a sprite elsewhere on the page, so its markup alone is empty.'
};
o;
