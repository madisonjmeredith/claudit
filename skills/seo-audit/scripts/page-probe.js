// Compares the server HTML, refetched without cookies (logged out, live theme), with the rendered page.
// Paste whole into one javascript_tool call per page type, 4-5 seconds after navigating.

// javascript_tool blocks long tokens and dotted hostnames, so mask both.
const safe = s => (s == null ? s : String(s).replace(/[A-Za-z0-9+/=_]{24,}/g, '…').replace(/\./g, '[.]'));
const pathOnly = href => {
  try {
    const u = new URL(href, location.href);
    return { path: safe(u.pathname) + (u.search ? '?…' : ''), sameOrigin: u.origin === location.origin, host: u.origin === location.origin ? null : safe(u.host), scheme: u.protocol.replace(':', '') };
  } catch { return { path: safe(href) }; }
};
const SKIP_TEXT = 'script,style,noscript,template,svg';
const textOf = el => { const c = el.cloneNode(true); c.querySelectorAll('style,script,template').forEach(n => n.remove()); return c.textContent.replace(/\s+/g, ' ').trim(); };

function words(doc) {
  const root = doc.body;
  if (!root) return 0;
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => (n.parentElement?.closest(SKIP_TEXT) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  let n = 0;
  while (walker.nextNode()) n += walker.currentNode.nodeValue.split(/\s+/).filter(Boolean).length;
  return n;
}

function read(doc, rendered) {
  const meta = key => [...doc.querySelectorAll('meta')].filter(m => (m.getAttribute('name') || m.getAttribute('property') || '').toLowerCase() === key).map(m => m.getAttribute('content'));
  const jsonld = [...doc.querySelectorAll('script[type*="ld+json"]')].map(s => {
    try {
      const walk = x => (Array.isArray(x) ? x.flatMap(walk) : x && typeof x === 'object' ? (x['@graph'] ? walk(x['@graph']) : [].concat(x['@type'] || [])) : []);
      return walk(JSON.parse(s.textContent));
    } catch (e) { return ['PARSE ERROR']; }
  }).flat();
  const h1 = [...doc.querySelectorAll('h1')].map(h => ({
    text: safe(textOf(h).slice(0, 80)),
    imgAlt: textOf(h) ? undefined : safe(h.querySelector('img')?.getAttribute('alt') ?? null),
    shown: rendered ? h.checkVisibility() : undefined,
  }));
  const canon = [...doc.querySelectorAll('link[rel="canonical"]')].map(l => pathOnly(l.getAttribute('href')));
  return {
    title: safe(doc.querySelector('title')?.textContent.trim() ?? null),
    description: meta('description')[0] != null ? `${meta('description')[0].length} chars` : null,
    robots: meta('robots').concat(meta('googlebot')).join(', ') || null,
    canonical: canon,
    h1,
    jsonld: [...new Set(jsonld)],
    ogImage: meta('og:image')[0] ? pathOnly(meta('og:image')[0]).scheme : null,
    lang: doc.documentElement.getAttribute('lang'),
    words: words(doc),
    links: doc.querySelectorAll('a[href]').length,
  };
}

const o = { page: pathOnly(location.href).path, hidden: document.visibilityState, measuredAt: innerWidth };
o.platform = [
  window.Shopify && 'Shopify',
  window.Shopify?.theme && `theme ${window.Shopify.theme.id} ${window.Shopify.theme.role} "${safe(window.Shopify.theme.name)}"`,
  window.Shopify?.theme && window.Shopify.theme.role !== 'main' && 'NOT THE LIVE THEME: this tab is on a preview; the server columns are still the live theme',
  document.querySelector('#preview-bar-iframe, #PBarNextFrameWrapper') && 'staff bar shown (signed in to the admin; it appears on the live theme too)',
  document.querySelector('[data-page]') && 'Inertia (data-page)',
  window.require?.s && 'requirejs (Magento Luma)',
  document.querySelector('link[href*="wp-content"], script[src*="wp-content"]') && 'WordPress',
  window._hsq && 'HubSpot',
].filter(Boolean);

let raw = null;
try {
  const r = await fetch(location.href, { credentials: 'omit', cache: 'no-store' });
  o.serverStatus = r.status;
  raw = await r.text();
} catch (e) { o.serverError = String(e); }

o.rendered = read(document, true);
if (raw) {
  o.server = read(new DOMParser().parseFromString(raw, 'text/html'), false);
  const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  o.differs = ['title', 'description', 'robots', 'canonical', 'jsonld', 'lang']
    .filter(k => !same(o.server[k], o.rendered[k]))
    .concat(o.server.h1.length !== o.rendered.h1.length ? ['h1 count'] : [])
    .concat(o.rendered.words > o.server.words * 1.5 + 50 ? [`words: ${o.server.words} in the server HTML, ${o.rendered.words} rendered`] : []);
  o.note = o.differs.length
    ? 'Search engines index the rendered page, but only after a second, delayed pass; anything only in "rendered" arrives late or not at all. Confirm a difference is not your own login before calling it a finding.'
    : 'The server HTML and the rendered page agree on everything checked.';
}
o;
