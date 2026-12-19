// Per-page accessibility probe. Paste whole into one javascript_tool call ~5s after navigating.
// Set IGNORE, POPUPS, and SCROLL_STEPS per site.

const IGNORE = /PBarNextFrame|web-pixel-sandbox|kl-private|klaviyo|junip|\brc-|yotpo|onetrust|CybotCookiebot|grecaptcha|hubspot-messages|hs-eu-cookie/;
const POPUPS = '.kl-private-reset-css-Xuajs1,#onetrust-consent-sdk,#CybotCookiebotDialog,#hs-eu-cookie-confirmation';
const SCROLL_STEPS = 12;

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
const CLICK_ATTR = /^(@click|x-on:click|wire:click|onclick)(?!\.(away|outside|window|document))/;
const KO_CLICK = /(^|[{,])\s*click\s*:/;
const INTERACTIVE_TAGS = ['BUTTON', 'A', 'INPUT', 'SELECT', 'TEXTAREA', 'SUMMARY', 'LABEL', 'OPTION'];
const nonSemantic = e => !INTERACTIVE_TAGS.includes(e.tagName) && !(e.getAttribute('role') && e.hasAttribute('tabindex'));
const jqClicks = n => window.jQuery?._data?.(n, 'events')?.click || [];
// React 17+ keeps a node's props under __reactProps$<random>; React 16 used __reactEventHandlers$.
const clickVia = (e, jq) => {
  if (e.hasAttributes()) {
    const names = e.getAttributeNames();
    if (names.some(n => CLICK_ATTR.test(n))) return 'attribute';
    if (names.includes('data-bind') && KO_CLICK.test(e.getAttribute('data-bind'))) return 'knockout';
  }
  const rk = Object.keys(e).find(k => k.startsWith('__reactProps$') || k.startsWith('__reactEventHandlers$'));
  if (rk && e[rk]?.onClick) return 'react';
  return jq.some(h => !h.selector) ? 'jquery' : '';
};
// jQuery stores a delegated handler on the ancestor it was bound to, which can be above root.
const clicksIn = root => {
  const found = new Map();
  const scopes = new Map();
  const scope = (n, jq) => { for (const h of jq) if (h.selector) scopes.set(n, (scopes.get(n) || new Set()).add(h.selector)); };
  for (let n = root; n; n = n.parentNode) scope(n, jqClicks(n));
  for (const e of root.querySelectorAll('*')) {
    const jq = jqClicks(e);
    scope(e, jq);
    const via = clickVia(e, jq);
    if (via) found.set(e, via);
  }
  for (const [n, sels] of scopes) {
    const base = n.contains(root) ? root : n;
    for (const s of sels) {
      try { for (const e of base.querySelectorAll(s)) if (!found.has(e)) found.set(e, 'jquery-delegated'); } catch (e) {}
    }
  }
  return [...found];
};
// --- end shared helpers ---

const popupsRemoved = document.querySelectorAll(POPUPS).length;
document.querySelectorAll(POPUPS).forEach(e => e.remove());

// Some themes scroll the body instead of the page. A smooth scroll stalls in a hidden tab.
const scroller = [document.scrollingElement, document.body].find(e => e.scrollHeight > e.clientHeight + 50) || document.scrollingElement;
const h = scroller.scrollHeight;
for (let y = 0; y < h; y += Math.max(800, h / SCROLL_STEPS)) {
  scroller.scrollTo({ top: y, behavior: 'instant' });
  await new Promise(r => setTimeout(r, 150));
}
const scrolledTo = Math.round(scroller.scrollTop);
scroller.scrollTo({ top: 0, behavior: 'instant' });

if (!window.axe) {
  const src = await fetch('https://cdnjs.cloudflare.com/ajax/libs/axe-core/4.10.2/axe.min.js').then(r => r.text());
  (0, eval)(src);
}
const root = document.documentElement;
const rootStyle = root.getAttribute('style');
// If the body scrolls, axe skips text past the first screen unless the root's overflow is visible.
if (scroller === document.body) root.style.setProperty('overflow', 'visible', 'important');
const res = await axe.run(document, {
  runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] },
  resultTypes: ['violations', 'incomplete']
});
if (rootStyle === null) root.removeAttribute('style'); else root.setAttribute('style', rootStyle);

const rects = new Map();
const styles = new Map();
const rectOf = e => { let r = rects.get(e); if (!r) { r = e.getBoundingClientRect(); rects.set(e, r); } return r; };
const styleOf = e => { let c = styles.get(e); if (!c) { c = getComputedStyle(e); styles.set(e, c); } return c; };
const visC = e => vis(e, rectOf(e), styleOf(e));

const contrast = n => {
  const d = n.any[0]?.data;
  return d?.fgColor ? ` fg=${d.fgColor} bg=${d.bgColor} r=${d.contrastRatio} sz=${d.fontSize}` : '';
};
const nodeTxt = n => {
  try { return document.querySelector(n.target.at(-1))?.textContent?.trim().slice(0, 25) || ''; } catch (e) { return ''; }
};
const own = v => !v.nodes.every(n => IGNORE.test(n.target.join()));

// --- platform tells: keep byte-identical in both page probes ---
const assetUrls = [...document.querySelectorAll('script[src],link[rel=stylesheet][href]')].map(e => e.src || e.href);
const assetMatch = (re, label) => [...new Set(assetUrls.map(u => re.exec(u)?.[1]).filter(Boolean))].map(m => label + ' ' + m);
// No version strings: javascript_tool redacts any value shaped like 2.4.7.
const platform = [
  ...['Shopify', 'hyva', 'requirejs', 'Alpine', 'jQuery', 'Livewire', 'DIVI', 'elementorFrontend', 'wc_add_to_cart_params', '_hsq'].filter(k => window[k]),
  window.Shopify?.theme && 'theme ' + Shopify.theme.id + ' ' + Shopify.theme.role,
  ...assetMatch(/\/static\/(?:version\d+\/)?frontend\/([^/]+\/[^/]+)\//, 'magento'),
  ...assetMatch(/\/wp-content\/themes\/([^/]+)\//, 'wordpress'),
  assetUrls.some(u => /hubspotusercontent|hs-scripts|hsappstatic/.test(u)) && 'hubspot assets',
  document.querySelector('[data-bind]') && 'data-bind',
  document.querySelector('[wire\\:id]') && 'wire:id',
  document.querySelector('[data-page]') && 'data-page',
  [...document.body.children].some(e => Object.keys(e).some(k => k.startsWith('__react') || k === '_reactRootContainer')) && 'react'
].filter(Boolean);
// --- end platform tells ---
const o = { url: location.pathname + location.search, platform };
o.viewportMeta = document.querySelector('meta[name=viewport]')?.content;
o.measuredAt = { innerWidth: window.innerWidth, innerHeight: window.innerHeight, dpr: window.devicePixelRatio };
o.popupsRemoved = popupsRemoved;
o.scrolled = { to: scrolledTo, of: h, note: 'If "to" is 0 on a long page, the scroll never ran and text that fades in on scroll was measured as hidden.' };

o.violations = res.violations.filter(own).map(v =>
  `${v.id} [${v.impact}] ${v.tags.filter(t => /wcag\d/.test(t)).join(',')} x${v.nodes.length} :: ` +
  v.nodes.slice(0, 4).map(n => n.target.join(' ').slice(0, 90) + contrast(n) + ' "' + nodeTxt(n) + '"').join(' || ')
);
o.incomplete = res.incomplete.filter(own).map(v =>
  `${v.id} x${v.nodes.length}` + (v.id === 'color-contrast'
    ? ' :: ' + v.nodes.filter(n => n.any[0]?.data?.contrastRatio).slice(0, 8).map(n => n.target.join(' ').slice(0, 70) + contrast(n) + ' "' + nodeTxt(n) + '"').join(' || ')
    : '')
);
o.ignoredThirdParty = res.violations.filter(v => !own(v)).map(v => `${v.id} x${v.nodes.length} :: ` + v.nodes[0].target.join(' ').slice(0, 60));

const headingEls = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')];
o.headings = headingEls.filter(e => vis(e)).map(x => x.tagName + ':' + txt(x, 35));
o.h1Count = headingEls.filter(e => e.tagName === 'H1').length;
o.landmarks = {
  header: document.querySelectorAll('header,[role=banner]').length,
  main: document.querySelectorAll('main,[role=main]').length,
  nav: [...document.querySelectorAll('nav,[role=navigation]')].map(n => n.getAttribute('aria-label') || n.getAttribute('aria-labelledby') || '(unlabeled)'),
  footer: document.querySelectorAll('footer,[role=contentinfo]').length,
  dialogs: [...document.querySelectorAll('[role=dialog],dialog')].map(d => sel(d) + ' modal=' + d.getAttribute('aria-modal') + ' label=' + (d.getAttribute('aria-label') || d.getAttribute('aria-labelledby'))),
  live: [...document.querySelectorAll('[aria-live],[role=status],[role=alert]')].map(sel).slice(0, 12)
};
const first = document.querySelector('a[href],button,input,[tabindex]:not([tabindex="-1"])');
o.skipLink = { first: first && sel(first) + ' "' + txt(first) + '"', any: [...document.querySelectorAll('a[href^="#"]')].filter(a => /skip/i.test(a.textContent)).map(a => a.getAttribute('href')) };

const clickable = clicksIn(document);
const byVia = {};
for (const [, via] of clickable) byVia[via] = (byVia[via] || 0) + 1;
const bad = clickable.filter(([e]) => nonSemantic(e));
const samples = new Set();
for (const [e, via] of bad) {
  if (samples.size === 30) break;
  samples.add(sel(e) + ' via=' + via + ' vis=' + visC(e) + ' "' + txt(e) + '"');
}
o.nonSemanticClick = {
  total: clickable.length,
  byVia,
  bad: bad.length,
  badVisible: bad.filter(([e]) => visC(e)).length,
  samples: [...samples],
  detects: 'Sees attribute handlers (@click, x-on:click, wire:click, onclick), Knockout click bindings, React onClick props, and jQuery click handlers, direct or delegated. Blind to addEventListener and Vue, so a page whose framework has no byVia entry is unseen, not clean. A delegated or React hit can be a container, a backdrop, or a stopPropagation-only handler; confirm a sample activates something before writing it up.'
};

const hiddenCache = new Map();
const hiddenAncestor = e => {
  const chain = [];
  let p = e;
  while (p && p !== document.body) {
    if (hiddenCache.has(p)) { const v = hiddenCache.get(p); chain.forEach(q => hiddenCache.set(q, v)); return v; }
    const c = styleOf(p);
    if (c.opacity === '0' || c.visibility === 'hidden' || c.display === 'none') { chain.forEach(q => hiddenCache.set(q, true)); hiddenCache.set(p, true); return true; }
    chain.push(p);
    p = p.parentElement;
  }
  chain.forEach(q => hiddenCache.set(q, false));
  return false;
};

const INTER = [...document.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea,[role=button],[role=link],[tabindex="0"]')];

o.focusableInvisible = INTER
  .filter(e => e.matches('a[href],button,input:not([type=hidden]),select,textarea,[tabindex="0"]'))
  .filter(e => !e.closest('[aria-hidden=true]') && !e.closest('[inert]') && e.tabIndex >= 0)
  .filter(hiddenAncestor)
  .map(e => sel(e) + ' "' + txt(e) + '"').slice(0, 15);

o.positiveTabindex = [...document.querySelectorAll('[tabindex]')].filter(e => +e.getAttribute('tabindex') > 0).map(sel);
o.ariaHiddenFocusable = [...document.querySelectorAll('[aria-hidden=true]')].filter(e => e.matches('a[href],button,input') || e.querySelector('a[href],button,input')).filter(visC).map(sel).slice(0, 10);

const inputs = [...document.querySelectorAll('input:not([type=hidden]),select,textarea')];
o.inputs = { total: inputs.length, unlabeled: inputs.filter(i => !(i.labels && i.labels.length) && !i.getAttribute('aria-label') && !i.getAttribute('aria-labelledby') && !i.getAttribute('title')).map(i => sel(i) + ' type=' + i.type + ' vis=' + visC(i)).slice(0, 12) };

o.smallTargets = INTER
  .filter(e => e.matches('a[href],button,input:not([type=hidden]),select,[role=button],[role=link],[tabindex="0"]'))
  .filter(visC)
  .flatMap(e => {
    const r = rectOf(e);
    return (r.width < 24 || r.height < 24) && !(e.tagName === 'A' && e.closest('p,li,.rte'))
      ? [sel(e) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height) + ' "' + txt(e) + '"'] : [];
  }).slice(0, 20);
o.iconOnlyNoName = INTER
  .filter(e => e.matches('button,a[href]'))
  .filter(e => !e.textContent.trim() && !e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby') && !e.querySelector('img[alt]:not([alt=""]),svg title') && !e.title)
  .filter(visC).map(sel).slice(0, 10);

const spin = new Set();
if (document.getAnimations) {
  for (const a of document.getAnimations()) {
    try {
      if (a.playState === 'running' && a.effect?.getComputedTiming().iterations === Infinity) {
        const s = sel(a.effect.target);
        if (s) spin.add(s);
      }
    } catch (e) {}
  }
}
const AUTOPLAY_LIBS = [
  ['splide', '.splide', s => s.getAttributeNames().some(n => /autoplay/i.test(n) || /autoplay/i.test(s.getAttribute(n) || ''))],
  ['swiper', '.swiper', s => s.swiper?.params.autoplay?.enabled],
  ['slick', '.slick-initialized', s => s.slick?.options?.autoplay],
  ['owl', '.owl-carousel', s => window.jQuery?.data(s, 'owl.carousel')?.settings?.autoplay],
  ['divi', '.et_pb_slider.et_slider_auto', () => true]
];
const pauseSignal = b => /pause|play|stop/i.test(txt(b) + ' ' + (typeof b.className === 'string' ? b.className : '') + ' ' + b.getAttributeNames().filter(n => /^data-/.test(n)).join(' ')) || b.hasAttribute('aria-pressed');
o.autoplay = {
  infiniteAnimations: [...spin].slice(0, 12),
  crossfade: [...document.querySelectorAll('[x-data*="autoplay" i],[x-data*="crossfade" i],[x-data*="slideshow" i]')].map(e => sel(e) + ' ' + (e.getAttribute('x-data') || '').slice(0, 80)),
  libraryAuto: AUTOPLAY_LIBS.flatMap(([lib, q, on]) => [...document.querySelectorAll(q)].filter(on).map(s => lib + ' ' + sel(s))),
  video: [...document.querySelectorAll('video')].map(v => sel(v) + ' autoplay=' + v.autoplay + ' controls=' + v.controls + ' loop=' + v.loop),
  marquee: document.querySelectorAll('marquee,[class*="marquee"],[class*="ticker"]').length,
  pauseButtons: [...document.querySelectorAll('button,[role=button],input[type=button]')].filter(pauseSignal).map(sel).slice(0, 10),
  note: 'pauseButtons is page-wide and matched on English text plus class/data/aria-pressed signals: a localized or icon-only control can be missed, and an unrelated "Play video" button elsewhere can mask a hero with no pause control. Confirm the control belongs to the rotating region by eye before writing or clearing 2.2.2.'
};
let rm = false;
outer: for (const ss of document.styleSheets) {
  try { for (const r of ss.cssRules) if (r.media && /reduced-motion/.test(r.media.mediaText)) { rm = true; break outer; } } catch (e) {}
}
o.prefersReducedMotion = rm;

const imgs = [...document.images];
const noAlt = imgs.filter(i => !i.hasAttribute('alt'));
o.images = { total: imgs.length, noAlt: noAlt.length, emptyAlt: imgs.filter(i => i.getAttribute('alt') === '').length, noAltVisible: noAlt.filter(i => visC(i)).map(i => i.src.split('/').pop().slice(0, 50)).slice(0, 8) };
const svgs = [...document.querySelectorAll('svg')];
o.svg = { total: svgs.length, hidden: svgs.filter(s => s.getAttribute('aria-hidden') === 'true').length, roleImg: svgs.filter(s => s.getAttribute('role') === 'img').length };
o.iframesNoTitle = [...document.querySelectorAll('iframe:not([title])')].filter(f => !IGNORE.test(f.id + f.className)).map(f => (f.src || '').slice(0, 80) + ' vis=' + visC(f));

const links = [...document.querySelectorAll('a')];
o.links = {
  total: links.length,
  emptyHrefVisible: links.filter(a => (a.getAttribute('href') === '' || a.getAttribute('href') === '#') && visC(a)).map(a => sel(a) + ' "' + txt(a) + '"').slice(0, 12),
  newTabNoCue: links.filter(a => a.target === '_blank' && !/new (tab|window)/i.test(a.getAttribute('aria-label') || a.textContent)).filter(visC).map(a => txt(a)).slice(0, 8)
};
o.lang = document.documentElement.lang;
o;
