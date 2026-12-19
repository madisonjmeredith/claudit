// Stringified into the page: no imports, Node APIs, or module-scope values.

function cssFor(el) {
  const tag = el.tagName.toLowerCase();
  if (tag.includes('-')) return tag;
  if (el.id && /^[A-Za-z][\w-]*$/.test(el.id) && document.querySelectorAll('#' + CSS.escape(el.id)).length === 1) {
    return '#' + CSS.escape(el.id);
  }
  const stable = Array.from(el.classList).filter(
    (c) => !/^(is-|has-|active|open|focus|hover|visible|hidden|show|aos|animate|loaded|loading|lazy|js-drawer-open$)/i.test(c)
      && !/\d{4,}/.test(c),
  );
  for (let n = 1; n <= Math.min(3, stable.length); n++) {
    const s = tag + stable.slice(0, n).map((c) => '.' + CSS.escape(c)).join('');
    if (document.querySelectorAll(s).length <= 3) return s;
  }
  if (stable.length) return tag + stable.slice(0, 3).map((c) => '.' + CSS.escape(c)).join('');
  for (const a of ['aria-label', 'aria-controls', 'data-action', 'name', 'href']) {
    const v = el.getAttribute(a);
    if (v && v.length < 60) return `${tag}[${a}="${v.replace(/"/g, '\\"')}"]`;
  }
  return el.parentElement ? `${cssFor(el.parentElement)} > ${tag}` : tag;
}

function cssForButton(el) {
  const tag = el.tagName.toLowerCase();
  const candidates = [cssFor(el), ...Array.from(el.classList).map((c) => `${tag}.${CSS.escape(c)}`)];
  for (const a of ['aria-label', 'aria-controls', 'data-action']) {
    if (el.getAttribute(a)) candidates.push(`${tag}[${a}="${CSS.escape(el.getAttribute(a))}"]`);
  }
  const matches = (s) => document.querySelectorAll(s).length;
  const working = candidates.filter((s) => firstVisible(s) === el).sort((x, y) => matches(x) - matches(y));
  return working[0] || candidates[0];
}

function words(el) {
  return [
    el.getAttribute('aria-label'), el.getAttribute('title'), el.getAttribute('href'), el.getAttribute('aria-controls'),
    el.id, typeof el.className === 'string' ? el.className : '', (el.textContent || '').slice(0, 40),
  ].join(' ').toLowerCase();
}

function headerRoots() {
  const roots = Array.from(document.querySelectorAll(
    'header, [role="banner"], .shopify-section-group-header-group, [id^="shopify-section"][id*="header"], .nav-sections',
  ));
  return roots.filter((r) => !roots.some((o) => o !== r && o.contains(r)));
}

function headerClickables() {
  return headerRoots()
    .flatMap((r) => Array.from(r.querySelectorAll('a, button, summary, [role="button"], [data-action="toggle-nav"]')))
    .filter(visibleIn);
}

function findSearchButton() {
  const el = headerClickables().find((e) => /search/.test(words(e)) && !/searchanise-result/.test(words(e)));
  return el ? cssForButton(el) : null;
}

function findCartButton() {
  const el = headerClickables().find((e) => /\/cart\/?$/.test(e.getAttribute('href') || '') || /\b(cart|bag|basket)\b/.test(words(e)));
  return el ? cssForButton(el) : null;
}

function findMenuButton() {
  const score = (e) => {
    const w = words(e);
    const r = e.getBoundingClientRect();
    if (!/(menu|hamburger|burger|nav-?toggle|drawer-open-nav|navigation|drawer)/.test(w)) return -1;
    if (/(search|cart|bag|account|login|currency|country|language)/.test(w) || r.width > 120) return -1;
    const href = e.getAttribute('href');
    let n = 0;
    if (e.tagName === 'BUTTON' || e.tagName === 'SUMMARY' || e.getAttribute('role') === 'button') n += 3;
    if (e.hasAttribute('aria-controls') || e.hasAttribute('aria-expanded')) n += 2;
    if (/^(open )?(main )?(menu|navigation)$/i.test((e.getAttribute('aria-label') || '').trim())) n += 2;
    if (href && href !== '#' && !href.startsWith('#')) n -= 4;
    if (Math.abs(r.width - r.height) < 24) n += 1;
    return n;
  };
  const best = headerClickables().map((e) => [e, score(e)]).filter(([, n]) => n >= 0).sort((a, b) => b[1] - a[1])[0];
  return best ? cssForButton(best[0]) : null;
}

function findDesktopMenu() {
  const navs = headerRoots().flatMap((r) => Array.from(r.querySelectorAll('nav, [role="navigation"], ul'))).filter(visibleIn);
  const nav = navs.sort((a, b) => b.querySelectorAll('a').length - a.querySelectorAll('a').length)[0];
  if (!nav) return null;
  const hasMenu = '[class*="dropdown"], [class*="mega"], [class*="submenu"], [class*="has-child"], [class*="has-sub"], [aria-haspopup], [aria-expanded]';
  const triggers = Array.from(nav.querySelectorAll('li, details')).filter((item) => {
    const outer = item.parentElement && item.parentElement.closest('li, details');
    if (outer && nav.contains(outer)) return false;
    return item.matches(hasMenu) || item.querySelector(`ul, ${hasMenu}`);
  }).map((item) => item.querySelector(
    ':scope > details > summary, :scope > summary, :scope > a, :scope > button, :scope > div, :scope > span, a, summary',
  ))
    .filter((e) => e && visibleIn(e));
  if (!triggers.length) return null;
  const first = triggers[0];
  const candidates = [];
  if (first.tagName === 'SUMMARY') candidates.push(`${cssFor(nav)} details > summary`);
  const cls = Array.from(first.classList).filter((c) => !/^(is-|active|open|focus)/.test(c));
  if (cls.length) candidates.push(`${cssFor(nav)} ${first.tagName.toLowerCase()}.${CSS.escape(cls[0])}`);
  if (first.getAttribute('aria-haspopup') !== null) candidates.push(`${cssFor(nav)} [aria-haspopup]`);
  if (first.getAttribute('aria-expanded') !== null) candidates.push(`${cssFor(nav)} ${first.tagName.toLowerCase()}[aria-expanded]`);
  for (const sel of candidates) {
    const hits = allVisible(sel);
    if (hits.length && triggers.every((t) => hits.includes(t)) && hits.length <= triggers.length + 2) {
      return { selector: sel, count: hits.length };
    }
  }
  return { selector: cssFor(first), count: 1, partial: true };
}

function findPopup() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const inHeader = (el) => headerRoots().some((r) => r.contains(el));
  const all = Array.from(document.querySelectorAll('body *')).filter((el) => {
    const s = getComputedStyle(el);
    if (s.position !== 'fixed' || inHeader(el) || !visibleIn(el)) return false;
    if (s.pointerEvents === 'none' && !el.querySelector('input, button, a')) return false;
    if (!(el.innerText || '').trim() && !el.querySelector('input, img, iframe, video')) return false;
    const r = el.getBoundingClientRect();
    if (r.width * r.height < vw * vh * 0.08) return false;
    const w = words(el) + ' ' + (el.getAttribute('role') || '') + ' ' + (el.getAttribute('aria-modal') || '');
    return /popup|modal|newsletter|dialog|klaviyo|privy|justuno|attentive|aria-modal|true/.test(w) || !!el.querySelector('input[type="email"]');
  });
  const outer = all.filter((el) => !all.some((o) => o !== el && o.contains(el)));
  const box = outer.find((el) => el.querySelector('input[type="email"]')) || outer[0];
  if (!box) return null;
  const isClose = (e) => {
    const r = e.getBoundingClientRect();
    return /close|dismiss|no thanks|no, thanks|×|✕/.test(words(e)) && r.width > 0 && r.width < 220 && r.height < 120
      && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden';
  };
  const b = box.getBoundingClientRect();
  const close = Array.from(box.querySelectorAll('button, a, [role="button"]')).find(isClose)
    || Array.from(document.querySelectorAll('button[aria-label], a[aria-label], [role="button"][aria-label]')).find((e) => {
      const r = e.getBoundingClientRect();
      return isClose(e) && r.left >= b.left && r.right <= b.right && r.top >= b.top && r.bottom <= b.bottom;
    });
  return { open: cssFor(box), close: close ? `${cssFor(box)} ${cssFor(close)}` : null, hasEmail: !!box.querySelector('input[type="email"]') };
}

function newlyVisible(minAreaRatio) {
  const fresh = freshElements(minAreaRatio);
  const outer = fresh.filter((el) => !fresh.some((o) => o !== el && o.contains(el)));
  const el = outer[0];
  if (!el) return null;
  let toggle = null;
  const t = Array.from(el.querySelectorAll('details > summary, button[aria-expanded="false"], [aria-controls], .collapsible-trigger'))
    .filter(visibleIn)
    .find((e) => !/close|search|account|login|currency|country|language/.test(words(e)));
  if (t) toggle = `${cssFor(el)} ${t.tagName === 'SUMMARY' ? 'details > summary' : cssFor(t)}`;
  return { selector: cssFor(el), toggle };
}

function findOptions() {
  const scope = document.querySelector('main') || document.body;
  const radios = Array.from(scope.querySelectorAll('input[type="radio"]')).filter((r) => {
    const label = labelFor(r);
    return (visibleIn(r) || (label && visibleIn(label))) && !/newsletter|email|rating|review/i.test(r.name || '');
  });
  if (radios.length) {
    const group = radios[0].closest(
      '#infiniteoptions-container, [id*="option"], variant-selects, variant-radios, variant-picker, fieldset, form, [class*="variant"], [class*="option"]',
    );
    return { selector: group ? `${cssFor(group)} input[type="radio"]` : 'input[type="radio"]', count: radios.length, app: !!radios[0].closest('#infiniteoptions-container, [class*="spb-"], [id*="bold"], [class*="globo"]') };
  }
  const select = Array.from(scope.querySelectorAll('select')).filter(visibleIn).find((s) => s.closest('form[action*="/cart/add"], variant-selects, [class*="variant"], [class*="option"]'));
  if (select) return { selector: cssFor(select), count: select.options.length, app: false };
  const swatches = Array.from(scope.querySelectorAll('.swatch-option')).filter((e) => e.getBoundingClientRect().width > 0);
  if (swatches.length) return { selector: '.swatch-option', count: swatches.length, app: false };
  return null;
}

function findAddToCart() {
  const scope = document.querySelector('main') || document.body;
  const el = document.querySelector('#product-addtocart-button')
    || Array.from(scope.querySelectorAll('button, input[type="submit"], a[class*="button"]'))
      .find((e) => e.getBoundingClientRect().width > 0 && /add to (cart|bag|basket)/i.test(e.textContent + ' ' + (e.value || '') + ' ' + (e.getAttribute('aria-label') || '')));
  return el ? cssFor(el) : null;
}

function detectPlatform() {
  if (window.Shopify && Shopify.theme) return 'shopify';
  const { name } = currentBuild() || {};
  return (name && name.includes('/')) || window.hyva || document.querySelector('script[type="text/x-magento-init"]') ? 'magento' : 'site';
}

function shortText(el) {
  return ((el && el.textContent) || '').trim().replace(/\s+/g, ' ').slice(0, 60);
}

function ownLinks(selector) {
  const out = [];
  for (const a of document.querySelectorAll(selector)) {
    try {
      const url = new URL(a.getAttribute('href'), location.href);
      if (url.origin === location.origin) out.push({ a, url });
    } catch (e) {}
  }
  return out;
}

function siteLinks() {
  const skip = /(^|[/-])(log-?in|log-?out|sign-?in|sign-?out|register|account|customer|checkout|cart|basket|wishlist|compare|sales|search|catalogsearch|admin|wp-admin)([/.?-]|$)|\/stores\/store\/|\.(pdf|zip|jpe?g|png|webp|svg|xml|mp4)$/i;
  const header = headerRoots();
  const seen = new Set([location.pathname]);
  const out = [];
  for (const { a, url } of ownLinks('a[href]')) {
    if (url.search || skip.test(url.pathname) || seen.has(url.pathname)) continue;
    seen.add(url.pathname);
    out.push({
      path: url.pathname,
      text: shortText(a),
      where: header.some((r) => r.contains(a)) ? 'header' : a.closest('footer, [role="contentinfo"]') ? 'footer' : 'main',
    });
  }
  return out;
}

function magentoPage() {
  const cls = ' ' + document.body.className + ' ';
  const products = new Map();
  for (const { a, url } of ownLinks('.product-item a[href], .product-item-info a[href]')) {
    products.set(url.pathname, products.get(url.pathname) || shortText(a));
  }
  return {
    kind: / catalog-category-view /.test(cls) ? 'category' : / catalog-product-view /.test(cls) ? 'product' : 'other',
    type: (cls.match(/ page-product-([\w-]+) /) || [])[1] || null,
    title: shortText(document.querySelector('h1')),
    products: Array.from(products, ([path, text]) => ({ path, text })),
  };
}

function pageLinks() {
  const out = { collections: [], products: [], pages: [], blogs: [], articles: [] };
  const links = new Map();
  for (const { a, url } of ownLinks('a[href]')) {
    const p = url.pathname.replace(/\/$/, '');
    links.set(p, links.get(p) || shortText(a));
  }
  for (const [p, text] of links) {
    let m;
    if ((m = p.match(/^(?:\/collections\/[^/]+)?\/products\/([^/?#]+)$/))) out.products.push({ handle: m[1], text });
    else if ((m = p.match(/^\/collections\/([^/?#]+)$/)) && !['all', 'vendors', 'types'].includes(m[1])) out.collections.push({ handle: m[1], text });
    else if ((m = p.match(/^\/pages\/([^/?#]+)$/))) out.pages.push({ handle: m[1], text });
    else if ((m = p.match(/^\/blogs\/([^/?#]+)\/([^/?#]+)$/)) && m[2] !== 'tagged') out.articles.push({ path: p, text });
    else if ((m = p.match(/^\/blogs\/([^/?#]+)$/))) out.blogs.push({ handle: m[1], text });
  }
  return out;
}

export const DISCOVER_HELPERS = [cssFor, cssForButton, words, headerRoots, headerClickables, findSearchButton, findCartButton, findMenuButton,
  findDesktopMenu, findPopup, newlyVisible, findOptions, findAddToCart, detectPlatform, shortText, ownLinks, siteLinks, magentoPage, pageLinks].map(String).join('\n');
