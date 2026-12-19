// Stringified into the page: no imports, Node APIs, or module-scope values.

function visibleIn(el) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const r = el.getBoundingClientRect();
  const w = Math.min(r.right, vw) - Math.max(r.left, 0);
  const h = Math.min(r.bottom, vh) - Math.max(r.top, 0);
  if (w < 20 || h < 20) return false;
  for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
    const s = getComputedStyle(e);
    if (s.display === 'none' || s.visibility === 'hidden' || parseFloat(s.opacity) < 0.05) return false;
  }
  return true;
}

function firstVisible(selector) {
  let els;
  try {
    els = document.querySelectorAll(selector);
  } catch (e) {
    return null;
  }
  return Array.from(els).find(visibleIn) || null;
}

function allVisible(selector) {
  let els;
  try {
    els = document.querySelectorAll(selector);
  } catch (e) {
    return [];
  }
  return Array.from(els).filter(visibleIn);
}

function freshElements(minAreaRatio) {
  const before = window.__bsBefore || new Set();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  return Array.from(document.querySelectorAll('body *')).filter((el) => {
    if (before.has(el) || !visibleIn(el)) return false;
    const r = el.getBoundingClientRect();
    return (Math.min(r.right, vw) - Math.max(r.left, 0)) * (Math.min(r.bottom, vh) - Math.max(r.top, 0)) >= vw * vh * minAreaRatio;
  });
}

function snapshotVisible() {
  window.__bsBefore = new Set(Array.from(document.querySelectorAll('body *')).filter(visibleIn));
}

function freshArea() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  return freshElements(0).reduce((best, el) => {
    const r = el.getBoundingClientRect();
    return Math.max(best, (Math.min(r.right, vw) - Math.max(r.left, 0)) * (Math.min(r.bottom, vh) - Math.max(r.top, 0)) / (vw * vh));
  }, 0);
}

function variantId() {
  const f = document.querySelector('form[action*="/cart/add"] [name="id"]');
  return f ? f.value : null;
}

function labelFor(input) {
  return input.closest('label') || (input.id && document.querySelector('label[for="' + CSS.escape(input.id) + '"]')) || null;
}

function optionName(input) {
  const label = labelFor(input);
  return (input.getAttribute('aria-label') || (label && label.textContent) || input.value).trim().replace(/\s+/g, ' ').slice(0, 40);
}

function pickOption(selector, index) {
  let els = [];
  try {
    els = Array.from(document.querySelectorAll(selector));
  } catch (e) {}
  const radios = els.filter((e) => e.matches('input[type="radio"]') && !e.disabled);
  if (radios.length) {
    const input = radios[Math.min(index, radios.length - 1)];
    const label = labelFor(input) || input;
    label.scrollIntoView({ block: 'center', behavior: 'instant' });
    label.click();
    return { kind: 'radio', count: radios.length, value: optionName(input) };
  }
  const select = els.find((e) => e.tagName === 'SELECT' && e.getBoundingClientRect().width > 0);
  if (select) {
    select.selectedIndex = Math.min(index, select.options.length - 1);
    select.dispatchEvent(new Event('change', { bubbles: true }));
    select.scrollIntoView({ block: 'center', behavior: 'instant' });
    return { kind: 'select', count: select.options.length, value: select.options[select.selectedIndex].textContent.trim() };
  }
  const buttons = els.filter((e) => !e.matches('input, select, :disabled, .disabled') && e.getBoundingClientRect().width > 0);
  if (buttons.length) {
    const button = buttons[Math.min(index, buttons.length - 1)];
    button.scrollIntoView({ block: 'center', behavior: 'instant' });
    button.click();
    const value = button.getAttribute('aria-label') || button.getAttribute('data-option-label') || button.title || button.textContent;
    return { kind: 'button', count: buttons.length, value: String(value).trim().slice(0, 40) };
  }
  return { count: 0 };
}

function chooseNextOption() {
  const usable = (e) => !e.disabled && !e.classList.contains('disabled');
  for (const group of document.querySelectorAll('.product-options-wrapper .swatch-attribute')) {
    const option = Array.from(group.querySelectorAll('.swatch-option')).find(usable);
    if (!option || group.querySelector('.swatch-option.selected')) continue;
    option.click();
    return option.getAttribute('aria-label') || option.textContent.trim();
  }
  const fields = Array.from(document.querySelectorAll('[name^="super_attribute"]')).filter((f) => f.form && f.form.id === 'product_addtocart_form');
  for (const field of fields) {
    const group = fields.filter((f) => f.name === field.name);
    if (field.type === 'radio' && !group.some((f) => f.checked)) {
      const radio = group.find(usable);
      if (!radio) continue;
      (labelFor(radio) || radio).click();
      return optionName(radio);
    }
    if (field.tagName === 'SELECT' && !field.value && field.getBoundingClientRect().width > 0) {
      const option = Array.from(field.options).find((o) => o.value && !o.disabled);
      if (!option) continue;
      field.value = option.value;
      field.dispatchEvent(new Event('change', { bubbles: true }));
      return option.textContent.trim();
    }
  }
  return null;
}

function bringIntoView(selector) {
  const el = Array.from(document.querySelectorAll(selector)).find((e) => {
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' && !e.disabled;
  });
  if (el) el.scrollIntoView({ block: 'center', behavior: 'instant' });
  return el || null;
}

function cartLooksEmpty() {
  const text = ((document.querySelector('main') || document.body).innerText || '').slice(0, 4000);
  return /(cart|bag|basket) is (currently |now )?empty|no items in your (shopping )?(cart|bag|basket)/i.test(text);
}

function currentBuild() {
  if (window.Shopify && Shopify.theme) return { id: Shopify.theme.id, name: Shopify.theme.name, role: Shopify.theme.role };
  const urls = Array.from(document.querySelectorAll('link[rel="stylesheet"][href], script[src]')).map((e) => e.href || e.src);
  for (const re of [/\/static\/(?:version\d+\/)?frontend\/([^/]+\/[^/]+)\//, /\/wp-content\/themes\/([^/]+)\//]) {
    const hit = urls.map((u) => u.match(re)).find(Boolean);
    if (hit) return { id: hit[1], name: hit[1] };
  }
  return null;
}

function waitForElement(selector, mustBeVisible, ms, done) {
  const end = Date.now() + ms;
  const check = () => {
    let hit = false;
    try {
      hit = mustBeVisible ? !!firstVisible(selector) : !!document.querySelector(selector);
    } catch (e) {}
    if (hit || Date.now() >= end) done(hit);
    else setTimeout(check, 250);
  };
  check();
}

function scrollAndSettle(y, done) {
  window.scrollTo({ top: y, behavior: 'instant' });
  setTimeout(() => done({ vw: window.innerWidth, overflow: document.documentElement.scrollWidth > window.innerWidth + 1 }), 350);
}

function challenged() {
  if (/just a moment|verifying your connection|attention required|checking your browser|security verification|access denied|pardon our interruption/i.test(document.title)) return true;
  if (document.querySelector('#challenge-form, #challenge-running, #cf-challenge-running, .cf-browser-verification, [id^="cf-chl"]')) return true;
  // Cloudflare's iframe and script also load on ordinary pages, so rule those out before checking them.
  if (document.querySelector('header, footer, nav')) return false;
  if (document.querySelector('iframe[src*="challenges.cloudflare.com"], script[src*="/cdn-cgi/challenge-platform/"]')) return true;
  return /performing security verification|verify you are human/i.test((document.body && document.body.innerText || '').slice(0, 2000));
}

function probe(extraSelectors) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const doc = document.documentElement;
  const shown = (el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
  };
  const name = (el) => {
    const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).slice(0, 3).join('.') : '';
    return el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (cls ? '.' + cls : '');
  };
  const rect = (el) => {
    const r = el.getBoundingClientRect();
    return { x: Math.round(r.left), y: Math.round(r.top + window.scrollY), w: Math.round(r.width), h: Math.round(r.height) };
  };
  const clippedByAncestor = (el) => {
    for (let e = el.parentElement; e && e !== document.body && e !== doc; e = e.parentElement) {
      if (/hidden|clip|auto|scroll/.test(getComputedStyle(e).overflowX) && e.getBoundingClientRect().right <= vw + 1) return true;
    }
    return false;
  };

  const overflowX = doc.scrollWidth > vw + 1;
  const offenders = [];
  if (overflowX) {
    for (const el of document.body.querySelectorAll('*')) {
      if (offenders.length >= 8) break;
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.right > vw + 1 && shown(el) && !el.querySelector(':scope > *:not(script)') && !clippedByAncestor(el)) {
        offenders.push({ el: name(el), right: Math.round(r.right) });
      }
    }
  }

  const images = Array.from(document.images);
  const broken = images
    .filter((i) => i.complete && i.naturalWidth === 0 && (i.currentSrc || i.getAttribute('src')) && shown(i))
    .slice(0, 10)
    .map((i) => (i.currentSrc || i.src).slice(0, 140));

  const fontOf = (sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const family = getComputedStyle(el).fontFamily;
    const first = family.split(',')[0].trim();
    let loaded = null;
    try {
      loaded = document.fonts.check('16px ' + first);
    } catch (e) {}
    return { family: family.slice(0, 80), loaded };
  };

  const mainSections = () => {
    let root = document.querySelector('main') || document.body;
    const blocks = () => Array.from(root.children).filter((el) => shown(el) && !/^(SCRIPT|STYLE)$/.test(el.tagName));
    while (blocks().length === 1) root = blocks()[0];
    return blocks();
  };
  const themeSections = Array.from(document.querySelectorAll('.shopify-section')).filter(shown);
  const seen = {};
  const sections = (themeSections.length ? themeSections : mainSections()).map((el) => {
    const id = el.id.replace(/^shopify-section-/, '') || el.tagName.toLowerCase() + (el.classList[0] ? '.' + el.classList[0] : '');
    seen[id] = (seen[id] || 0) + 1;
    return { id: seen[id] > 1 ? `${id} (${seen[id]})` : id, ...rect(el) };
  });

  const elements = {};
  const watch = ['header', 'footer', 'main', 'iframe'].concat(extraSelectors || []);
  for (const sel of watch) {
    let all = [];
    try {
      all = Array.from(document.querySelectorAll(sel));
    } catch (e) {}
    const first = all.find(shown);
    elements[sel] = { count: all.length, visible: all.filter(shown).length, rect: first ? rect(first) : null };
  }

  const clipped = Array.from(document.querySelectorAll('button, .btn, .button, nav a, h1, h2, h3'))
    .filter((el) => shown(el) && el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflowX !== 'visible')
    .slice(0, 10)
    .map((el) => ({ el: name(el), text: el.textContent.trim().replace(/\s+/g, ' ').slice(0, 40) }));

  return {
    url: location.href,
    title: document.title,
    build: currentBuild(),
    viewport: {
      w: vw,
      h: vh,
      dpr: window.devicePixelRatio,
      screenW: window.screen ? window.screen.width : null,
    },
    docHeight: Math.max(doc.scrollHeight, document.body.scrollHeight),
    overflowX,
    offenders,
    images: images.length,
    broken,
    fonts: { body: fontOf('body'), heading: fontOf('h1, h2, .h1, .h2') },
    sections,
    elements,
    clipped,
    errors: (window.__qaErrors || []).slice(0, 10),
    ua: navigator.userAgent,
  };
}

function installErrorCollector() {
  if (window.__qaErrors) return;
  window.__qaErrors = [];
  window.addEventListener('error', (e) => {
    if (e.message) window.__qaErrors.push(String(e.message).slice(0, 200));
  });
  window.addEventListener('unhandledrejection', (e) => {
    window.__qaErrors.push('unhandledrejection: ' + String(e.reason).slice(0, 180));
  });
}

async function stabilize(done) {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const height = () => Math.max(document.documentElement.scrollHeight, document.body.scrollHeight);
  const h = window.innerHeight;
  let y = 0;
  for (let n = 0; n < 30 && y < height() - h; n++) {
    y = Math.min(y + h, height() - h);
    window.scrollTo({ top: y, behavior: 'instant' });
    await sleep(200);
  }
  for (let n = 0; n < 30 && y > 0; n++) {
    y = Math.max(y - h, 0);
    window.scrollTo({ top: y, behavior: 'instant' });
    await sleep(100);
  }
  window.scrollTo({ top: 0, behavior: 'instant' });

  try {
    if (window.Flickity) {
      document.querySelectorAll('.flickity-enabled').forEach((el) => {
        const f = window.Flickity.data(el);
        if (f && f.options.autoPlay) {
          f.stopPlayer();
          f.select(0, false, true);
        }
      });
    }
    document.querySelectorAll('.swiper, .swiper-container').forEach((el) => {
      const s = el.swiper;
      if (s && s.autoplay && s.autoplay.running) {
        s.autoplay.stop();
        s.slideTo(0, 0);
      }
    });
    if (window.jQuery && window.jQuery.fn && window.jQuery.fn.slick) {
      window.jQuery('.slick-initialized').slick('slickPause').slick('slickGoTo', 0, true);
    }
    document.querySelectorAll('video').forEach((v) => {
      v.pause();
      v.currentTime = 0;
    });
  } catch (e) {}

  const start = Date.now();
  let pending = 0;
  while (Date.now() - start < 6000) {
    pending = Array.from(document.images).filter(
      (i) => (i.currentSrc || i.getAttribute('src')) && !i.complete && i.getBoundingClientRect().width > 0,
    ).length;
    if (!pending) break;
    await sleep(250);
  }
  await sleep(300);
  done({ pendingImages: pending });
}

export const IN_PAGE_HELPERS = [visibleIn, firstVisible, allVisible, freshElements, snapshotVisible, freshArea, variantId, labelFor,
  optionName, pickOption, chooseNextOption, bringIntoView, cartLooksEmpty, currentBuild, waitForElement, challenged].map(String).join('\n');

export const PROBE = `${currentBuild}\nreturn (${probe})(arguments[0]);`;
export const STABILIZE = `(${stabilize})(arguments[arguments.length - 1]);`;
export const SCROLL_AND_SETTLE = `(${scrollAndSettle})(arguments[0], arguments[arguments.length - 1]);`;
export const SHOT_INFO = 'return { vw: window.innerWidth, overflow: document.documentElement.scrollWidth > window.innerWidth + 1 };';
export const WAIT_FOR = `${IN_PAGE_HELPERS}\nwaitForElement(arguments[0], arguments[1], arguments[2], arguments[arguments.length - 1]);`;
export const inPage = (expr) => `${IN_PAGE_HELPERS}\nreturn ${expr};`;

export function landedScript(suppress) {
  return `${IN_PAGE_HELPERS}
    const blocked = challenged();
    if (!blocked) {
      (${installErrorCollector})();
      ${suppress ? `try { ${suppress} } catch (e) {}` : ''}
    }
    return {
      blocked,
      path: location.pathname,
      origin: location.origin,
      build: currentBuild(),
    };`;
}
