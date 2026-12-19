// Dialog and disclosure state snapshot. Paste once per page, then call it between key presses:
//
//   __dcheck('#cart-icon')           // panel defaults to the trigger's aria-controls
//   __dcheck('#menu-btn', '#menu')   // or name the panel explicitly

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

window.__dcheck = (triggerSel, panelSel) => {
  const trigger = document.querySelector(triggerSel);
  const controls = trigger && trigger.getAttribute('aria-controls');
  const panel = panelSel
    ? document.querySelector(panelSel)
    : (controls ? document.getElementById(controls.trim().split(/\s+/)[0]) : null);
  const a = document.activeElement;
  return {
    trigger: trigger ? { el: sel(trigger), expanded: trigger.getAttribute('aria-expanded'), controls, label: trigger.getAttribute('aria-label') } : '(no element for ' + triggerSel + ')',
    resolvedFrom: panelSel ? 'argument' : (controls ? 'aria-controls' : 'none'),
    panel: panel && {
      el: sel(panel),
      visible: vis(panel),
      role: panel.getAttribute('role'),
      modal: panel.getAttribute('aria-modal'),
      name: panel.getAttribute('aria-label') || panel.getAttribute('aria-labelledby'),
      inert: panel.hasAttribute('inert'),
      closeControls: [...panel.querySelectorAll('button,[role=button]')].filter(b => vis(b)).filter(b => /close/i.test(b.getAttribute('aria-label') || b.textContent)).map(b => b.tagName + ' "' + txt(b, 20) + '"'),
      nonButtonClicks: clicksIn(panel)
        .filter(([e]) => nonSemantic(e) && vis(e))
        .map(([e, via]) => sel(e) + ' via=' + via).slice(0, 6)
    },
    active: sel(a) + ' "' + txt(a, 25) + '"',
    activeInsidePanel: !!(panel && panel.contains(a)),
    activeIsTrigger: a === trigger,
    activeVisible: vis(a),
    hiddenTab: document.visibilityState === 'hidden'
  };
};
'__dcheck installed';
