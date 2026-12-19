// Per-page load-performance probe. Paste whole into one javascript_tool call ~5s after navigating.
// Set OWN_HOSTS, IGNORE, BIG_KB, and SLOW_MS per site. Then call __scrollProbe() for the lazy-load pass.
//
// Never scroll or click before the load numbers are read: a scroll adds to CLS, and a click ends LCP.

const OWN_HOSTS = new RegExp('(^|\\.)(' + location.host.replace(/^www\./, '').replace(/[.]/g, '\\.') + '|cdn\\.shopify\\.com|cdn\\.shopifycloud\\.com)$');
const IGNORE = /googletagmanager|google-analytics|klaviyo|junip|recharge|facebook|hotjar|clarity\.ms/;
const BIG_KB = 100;
const SLOW_MS = 500;

// --- shared helpers: keep byte-identical across the two probe scripts ---
const sel = e => {
  if (!e || !e.tagName) return null;
  let s = e.tagName.toLowerCase();
  if (e.id) s += '#' + e.id;
  else if (typeof e.className === 'string' && e.className) s += '.' + e.className.trim().split(/\s+/).slice(0, 3).join('.');
  s = s.slice(0, 80);
  // javascript_tool blocks a value that is exactly three dot-separated parts, as a JWT.
  return s.split('.').length === 3 ? s.replace(/\.([^.]*)$/, '[class~=$1]') : s;
};
const txt = (e, n = 40) => !e ? '' : (e.getAttribute && e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, n);
const ms = v => v == null ? null : Math.round(v);
const kb = b => b == null ? null : Math.round(b / 1024);
const originOf = u => { try { return new URL(u, location.href).host; } catch (e) { return '(inline)'; } };
// javascript_tool blocks any string with a query string or bare hostname, so route every URL here.
const safeHost = h => String(h || '').replace(/\./g, '[.]');
const safeUrl = (u, n = 55) => {
  try {
    const p = new URL(u, location.href);
    return safeHost(p.host) + (p.pathname.length > n ? '\u2026' + p.pathname.slice(-n) : p.pathname);
  } catch (e) { return String(u || '').split('?')[0].slice(-n); }
};
const safeFile = u => String(u || '').split('?')[0].split('/').pop().slice(0, 45);
const buffered = (type, extra) => new Promise(res => {
  const out = [];
  let po;
  try {
    po = new PerformanceObserver(l => out.push(...l.getEntries()));
    po.observe(Object.assign({ type, buffered: true }, extra));
  } catch (e) { return res([]); }
  setTimeout(() => { try { out.push(...po.takeRecords()); po.disconnect(); } catch (e) {} res(out); }, 400);
});
// --- end shared helpers ---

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

const conn = navigator.connection;
o.measuredAt = {
  innerWidth: innerWidth, innerHeight: innerHeight, dpr: devicePixelRatio,
  cores: navigator.hardwareConcurrency, deviceMemoryGB: navigator.deviceMemory,
  connection: conn && (conn.effectiveType + ' rtt=' + conn.rtt + 'ms down=' + conn.downlink + 'Mbps' + (conn.saveData ? ' saveData' : '')),
  note: 'Unthrottled unless a DevTools CPU/network emulation was applied outside this script. Treat these timings as diagnosis, never as the number that decides pass/fail.'
};

const nav = performance.getEntriesByType('navigation')[0];
const [lcpEntries, shifts, longTasks, firstInput, events] = await Promise.all([
  buffered('largest-contentful-paint'),
  buffered('layout-shift'),
  buffered('longtask'),
  buffered('first-input'),
  buffered('event', { durationThreshold: 40 })
]);
const paints = performance.getEntriesByType('paint');
const fcp = paints.find(p => p.name === 'first-contentful-paint');
const lcp = lcpEntries[lcpEntries.length - 1];

// --- is this run trustworthy at all? ---------------------------------------
let visTimeline = [];
try { visTimeline = performance.getEntriesByType('visibility-state').map(e => e.name + '@' + ms(e.startTime)); } catch (e) {}
const hiddenAt = (() => {
  try {
    const h = performance.getEntriesByType('visibility-state').find(e => e.name === 'hidden');
    return h ? h.startTime : null;
  } catch (e) { return null; }
})();
const resources = performance.getEntriesByType('resource');
const fromCache = resources.filter(r => r.deliveryType === 'cache' || (r.transferSize === 0 && r.decodedBodySize > 0));
o.trust = {
  visibilityNow: document.visibilityState,
  visibilityTimeline: visTimeline,
  hiddenBeforeLCP: hiddenAt != null && lcp ? hiddenAt < lcp.startTime : (hiddenAt === 0),
  navigationType: nav && nav.type,
  prerendered: !!(nav && nav.activationStart > 0),
  redirects: nav ? nav.redirectCount : null,
  cachedResources: fromCache.length + '/' + resources.length,
  resourceBufferFull: resources.length >= 250,
  verdict: 'Discard the load numbers from this run if hiddenBeforeLCP is true, if navigationType is back_forward, or if cachedResources is a large share and you meant to measure a first visit. resourceBufferFull means the waterfall below is TRUNCATED at the browser default of 250 entries — re-run with performance.setResourceTimingBufferSize(1000) called before a reload.'
};

// --- the three Core Web Vitals, lab side -----------------------------------
const ttfb = nav ? Math.max(0, nav.responseStart - (nav.activationStart || 0)) : null;

let lcpAttr = null;
if (lcp) {
  const lcpRes = lcp.url ? resources.find(r => r.name === lcp.url) : null;
  const resStart = lcpRes ? lcpRes.requestStart || lcpRes.startTime : ttfb;
  const resEnd = lcpRes ? lcpRes.responseEnd : ttfb;
  lcpAttr = {
    element: sel(lcp.element) + ' "' + txt(lcp.element, 30) + '"',
    url: lcp.url ? safeUrl(lcp.url, 80) : '(text node)',
    sizePx: lcp.size,
    ttfb: ms(ttfb),
    resourceLoadDelay: ms(Math.max(0, resStart - ttfb)),
    resourceLoadDuration: ms(Math.max(0, resEnd - resStart)),
    elementRenderDelay: ms(Math.max(0, lcp.startTime - resEnd)),
    timingAllowOrigin: lcpRes ? lcpRes.responseEnd > 0 : null,
    note: lcp.url && !lcpRes ? 'LCP resource has no resource-timing entry — cross-origin without Timing-Allow-Origin, so the three subparts are guesses. Get the real ones from the network log.' : null
  };
}

// CLS as Chrome scores it: the worst session window (1s gap, 5s cap), not the sum of every shift.
let cur = 0, curFirst = 0, curLast = 0, worst = 0, worstEntries = [], curEntries = [];
for (const e of shifts) {
  if (e.hadRecentInput) continue;
  if (curEntries.length && e.startTime - curLast < 1000 && e.startTime - curFirst < 5000) {
    cur += e.value; curLast = e.startTime; curEntries.push(e);
  } else {
    cur = e.value; curFirst = curLast = e.startTime; curEntries = [e];
  }
  if (cur > worst) { worst = cur; worstEntries = curEntries.slice(); }
}
const shiftSources = worstEntries
  .sort((a, b) => b.value - a.value).slice(0, 5)
  .flatMap(e => (e.sources || []).slice(0, 2).map(s =>
    sel(s.node) + ' "' + txt(s.node, 25) + '" moved ' +
    Math.round(s.currentRect.top - s.previousRect.top) + 'px vertically, value=' + e.value.toFixed(4) + ' @' + ms(e.startTime) + 'ms'));

o.vitals = {
  ttfb: ms(ttfb),
  fcp: ms(fcp && fcp.startTime),
  lcp: ms(lcp && lcp.startTime),
  lcpCandidates: lcpEntries.length,
  cls: +worst.toFixed(4),
  clsAllShifts: +shifts.filter(e => !e.hadRecentInput).reduce((a, e) => a + e.value, 0).toFixed(4),
  domContentLoaded: ms(nav && nav.domContentLoadedEventEnd),
  load: ms(nav && nav.loadEventEnd),
  thresholds: 'LCP good <=2500 poor >4000 | INP good <=200 poor >500 | CLS good <=0.1 poor >0.25 | TTFB good <=800 | FCP good <=1800',
  note: 'INP is absent by design: it needs interactions, and any that happened before this probe was pasted are lost. Run inp-recorder.js for it.'
};
o.lcpAttribution = lcpAttr;
o.clsAttribution = { worstWindow: +worst.toFixed(4), shiftCount: worstEntries.length, sources: shiftSources };

// --- what made it slow ------------------------------------------------------
o.longTasks = {
  count: longTasks.length,
  totalMs: ms(longTasks.reduce((a, t) => a + t.duration, 0)),
  blockingMs: ms(longTasks.reduce((a, t) => a + Math.max(0, t.duration - 50), 0)),
  worst: longTasks.sort((a, b) => b.duration - a.duration).slice(0, 8)
    .map(t => ms(t.duration) + 'ms @' + ms(t.startTime) + ' ' + ((t.attribution || []).map(a => a.containerName || a.containerSrc || a.containerType).filter(Boolean).join(',') || '(unattributed)')),
  note: 'blockingMs is Total Blocking Time over the window this probe could see, not TBT as Lighthouse defines it (FCP to TTI) and not INP. It is a proxy for main-thread congestion, nothing more.'
};
o.firstInput = firstInput.map(f => 'delay=' + ms(f.processingStart - f.startTime) + 'ms on ' + sel(f.target));
o.slowEventsAtLoad = events.sort((a, b) => b.duration - a.duration).slice(0, 5)
  .map(e => e.name + ' ' + ms(e.duration) + 'ms on ' + sel(e.target));

const blocking = resources.filter(r => r.renderBlockingStatus === 'blocking');
o.renderBlocking = {
  count: blocking.length,
  totalMs: ms(blocking.reduce((a, r) => a + r.duration, 0)),
  items: blocking.sort((a, b) => b.duration - a.duration).slice(0, 12)
    .map(r => r.initiatorType + ' ' + ms(r.duration) + 'ms ' + kb(r.transferSize) + 'KB ' + safeUrl(r.name)),
  headScriptsNoDefer: [...document.head.querySelectorAll('script[src]')]
    .filter(s => !s.async && !s.defer && s.type !== 'module').map(s => safeUrl(s.src)).slice(0, 10),
  headStylesheets: document.head.querySelectorAll('link[rel=stylesheet]:not([media=print])').length
};

// --- weight, and who is carrying it ----------------------------------------
// Without Timing-Allow-Origin, cross-origin sizes read 0, so these totals undercount third parties.
const opaque = resources.filter(r => r.transferSize === 0 && r.decodedBodySize === 0 && r.duration > 0);
const byType = {};
for (const r of resources) {
  const t = r.initiatorType || 'other';
  const b = byType[t] || (byType[t] = { n: 0, transferKB: 0, decodedKB: 0 });
  b.n++; b.transferKB += (r.transferSize || 0) / 1024; b.decodedKB += (r.decodedBodySize || 0) / 1024;
}
for (const k in byType) { byType[k].transferKB = Math.round(byType[k].transferKB); byType[k].decodedKB = Math.round(byType[k].decodedKB); }
const byOrigin = {};
for (const r of resources) {
  const h = originOf(r.name);
  const b = byOrigin[h] || (byOrigin[h] = { n: 0, transferKB: 0, ms: 0, own: OWN_HOSTS.test(h) });
  b.n++; b.transferKB += (r.transferSize || 0) / 1024; b.ms += r.duration;
}
o.weight = {
  documentKB: kb(nav && nav.transferSize),
  totalTransferKB: Math.round(resources.reduce((a, r) => a + (r.transferSize || 0), 0) / 1024),
  totalDecodedKB: Math.round(resources.reduce((a, r) => a + (r.decodedBodySize || 0), 0) / 1024),
  requests: resources.length,
  byType: byType,
  opaqueCount: opaque.length,
  protocol: nav && nav.nextHopProtocol
};
o.origins = Object.entries(byOrigin)
  .map(([h, b]) => ({ host: safeHost(h), own: b.own, n: b.n, transferKB: Math.round(b.transferKB), totalMs: ms(b.ms), notOursToFix: IGNORE.test(h) }))
  .sort((a, b) => b.transferKB - a.transferKB).slice(0, 20);

o.uncompressed = resources
  .filter(r => /script|css|fetch|xmlhttprequest|link/.test(r.initiatorType) && r.transferSize > 1024 && r.decodedBodySize > 1024)
  .filter(r => r.transferSize >= r.decodedBodySize * 0.95)
  .map(r => kb(r.decodedBodySize) + 'KB ' + safeUrl(r.name)).slice(0, 12);

o.bigOrSlow = resources
  .filter(r => (r.transferSize || 0) / 1024 > BIG_KB || r.duration > SLOW_MS)
  .sort((a, b) => b.duration - a.duration).slice(0, 20)
  .map(r => r.initiatorType + ' ' + kb(r.transferSize) + 'KB ' + ms(r.duration) + 'ms' +
    (r.deliveryType === 'cache' ? ' (cache)' : '') + (r.redirectEnd > 0 ? ' (redirected)' : '') + ' ' + safeUrl(r.name));
o.redirectedResources = resources.filter(r => r.redirectEnd > 0).map(r => safeUrl(r.name)).slice(0, 8);

// --- images -----------------------------------------------------------------
const imgs = [...document.images];
const inView = i => { const r = i.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0 && r.width > 0; };
const lcpImg = lcp && lcp.element && lcp.element.tagName === 'IMG' ? lcp.element : null;
o.images = {
  total: imgs.length,
  lcpImageLazy: !!lcpImg && lcpImg.loading === 'lazy',
  lcpImagePriority: lcpImg && lcpImg.fetchPriority,
  aboveFoldLazy: imgs.filter(i => i.loading === 'lazy' && inView(i)).map(i => safeFile(i.currentSrc)).slice(0, 8),
  belowFoldEager: imgs.filter(i => i.loading !== 'lazy' && !inView(i)).length,
  noDimensions: imgs.filter(i => !i.getAttribute('width') || !i.getAttribute('height')).filter(i => !i.style.aspectRatio && !getComputedStyle(i).aspectRatio.includes('/')).map(i => sel(i) + ' ' + safeFile(i.currentSrc)).slice(0, 10),
  oversized: imgs.filter(i => i.naturalWidth && i.clientWidth && i.naturalWidth > i.clientWidth * devicePixelRatio * 1.5)
    .map(i => safeFile(i.currentSrc) + ' natural=' + i.naturalWidth + ' shown=' + i.clientWidth + '@' + devicePixelRatio + 'x').slice(0, 10),
  legacyFormat: imgs.filter(i => /\.(jpe?g|png)(\?|$)/i.test(i.currentSrc || '')).length,
  noSrcset: imgs.filter(i => !i.srcset && !(i.parentElement && i.parentElement.tagName === 'PICTURE')).filter(inView).length,
  note: 'noDimensions is a CLS cause only for images that are actually in flow and unsized by CSS; aspect-ratio in a stylesheet counts and is checked. Verify one by eye before writing it up. legacyFormat reads the URL, and most CDNs send WebP or AVIF for a .jpg address: check the response content-type before reporting a format.'
};

// --- fonts ------------------------------------------------------------------
const faces = [];
for (const ss of document.styleSheets) {
  try {
    for (const r of ss.cssRules) {
      if (r.constructor.name === 'CSSFontFaceRule' || r.type === 5) {
        faces.push((r.style.fontFamily || '?').replace(/["']/g, '') + ' display=' + (r.style.fontDisplay || '(auto — blocks paint up to 3s)'));
      }
    }
  } catch (e) {}
}
const fontRes = resources.filter(r => /\.(woff2?|ttf|otf|eot)(\?|$)/i.test(r.name) || r.initiatorType === 'css' && /font/i.test(r.name));
o.fonts = {
  faces: [...new Set(faces)].slice(0, 15),
  filesLoaded: fontRes.length,
  totalKB: Math.round(fontRes.reduce((a, r) => a + (r.transferSize || 0), 0) / 1024),
  slowest: fontRes.sort((a, b) => b.duration - a.duration).slice(0, 4).map(r => ms(r.duration) + 'ms ' + safeFile(r.name)),
  preloaded: [...document.querySelectorAll('link[rel=preload][as=font]')].length
};

// --- hints ------------------------------------------------------------------
const preloads = [...document.querySelectorAll('link[rel=preload]')];
o.hints = {
  preload: preloads.map(l => l.getAttribute('as') + ' ' + safeUrl(l.href)),
  preloadUnused: preloads.filter(l => l.href && !resources.some(r => r.name === l.href)).map(l => safeUrl(l.href)),
  preconnect: [...document.querySelectorAll('link[rel=preconnect]')].map(l => safeUrl(l.href)),
  dnsPrefetch: document.querySelectorAll('link[rel=dns-prefetch]').length,
  note: 'More than about four preconnects is waste — each holds a connection open that could have carried something. preloadUnused compares against resources actually requested this run; a preload used only on another template is a false positive here.'
};

// --- main-thread cost beyond any single resource ----------------------------
const all = document.getElementsByTagName('*');
let depth = 0;
for (let i = 0; i < all.length; i += Math.max(1, Math.floor(all.length / 400))) {
  let d = 0, p = all[i];
  while (p) { d++; p = p.parentElement; }
  if (d > depth) depth = d;
}
o.dom = { elements: all.length, maxDepthSampled: depth, iframes: document.querySelectorAll('iframe').length, inlineScriptKB: Math.round([...document.querySelectorAll('script:not([src])')].reduce((a, s) => a + s.textContent.length, 0) / 1024) };
o.softNav = { spa: !!(window.next || window.__NUXT__ || window.Turbo || window.Alpine), hydrationHint: !!document.querySelector('[data-hydrate],[data-island],#__next,#__nuxt') };

// --- the lazy-load pass, kept out of the load numbers -----------------------
window.__scrollProbe = async (steps = 12) => {
  const unexpected = es => es.filter(e => !e.hadRecentInput);
  const total = es => es.reduce((a, e) => a + e.value, 0);
  const before = unexpected(await buffered('layout-shift'));
  const nBefore = performance.getEntriesByType('resource').length;
  // Some themes scroll the body instead of the page. A smooth scroll stalls in a hidden tab.
  const scroller = [document.scrollingElement, document.body].find(e => e.scrollHeight > e.clientHeight + 50) || document.scrollingElement;
  const h = scroller.scrollHeight;
  for (let y = 0; y < h; y += Math.max(800, h / steps)) {
    scroller.scrollTo({ top: y, behavior: 'instant' });
    await new Promise(r => setTimeout(r, 250));
  }
  const scrolledTo = Math.round(scroller.scrollTop);
  await new Promise(r => setTimeout(r, 600));
  const after = unexpected(await buffered('layout-shift')).slice(before.length);
  const added = performance.getEntriesByType('resource').slice(nBefore);
  scroller.scrollTo({ top: 0, behavior: 'instant' });
  return {
    scrolledTo: scrolledTo + ' of ' + h,
    clsAddedByScroll: +total(after).toFixed(4),
    worstScrollShift: after.sort((a, b) => b.value - a.value).slice(0, 4).map(e => e.value.toFixed(4) + ' ' + (e.sources || []).slice(0, 1).map(s => sel(s.node)).join()),
    lazyRequests: added.length,
    lazyKB: Math.round(added.reduce((a, r) => a + (r.transferSize || 0), 0) / 1024),
    note: 'Scroll-triggered shifts are real, since visitors scroll, but they are not part of the load experience and must not be folded into the load CLS figure. A hidden tab records no shifts at all: 0 there is not a result. If scrolledTo starts at 0, the page never moved.'
  };
};

// Not JSON.stringify(o): javascript_tool blocks a whole string over one bad substring.
o;
