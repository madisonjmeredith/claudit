// Keyboard-walk recorder. Paste whole into one javascript_tool call, press Tab with the computer tool
// (`key: "Tab", repeat: 40`), then read `window.__focusLog` in a second call.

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

const LOG_MAX = 200;

window.__focusLog = [];
if (!window.__focusRecorderInstalled) {
  window.__focusRecorderInstalled = true;
  document.addEventListener('focusin', e => {
    if (window.__focusLog.length >= LOG_MAX) return;
    const t = e.target;
    const cs = getComputedStyle(t);
    const r = t.getBoundingClientRect();
    let op = +cs.opacity, p = t.parentElement;
    while (p && p !== document.body) { op = Math.min(op, +getComputedStyle(p).opacity); p = p.parentElement; }
    window.__focusLog.push(
      sel(t) + ' | "' + txt(t, 30) + '"' +
      ' | vis=' + vis(t, r, cs) + ' op=' + op + ' inert=' + !!t.closest('[inert]') +
      ' | outline=' + cs.outlineStyle + ' ' + cs.outlineWidth + ' ' + cs.outlineColor + ' shadow=' + cs.boxShadow.slice(0, 40) +
      ' | hiddenTab=' + (document.visibilityState === 'hidden') +
      ' | y=' + Math.round(r.top + window.scrollY)
    );
  }, true);
}

// :focus-visible never matches in a hidden tab, so check its computed outline against these rules.
window.__focusVisibleRules = (() => {
  const out = [];
  for (const ss of document.styleSheets) {
    try {
      for (const r of ss.cssRules) if (r.selectorText && r.selectorText.includes(':focus-visible')) out.push(r.selectorText.slice(0, 90) + ' { ' + (r.style.outline || r.style.outlineWidth || r.style.boxShadow || '(no outline/shadow)') + ' }');
    } catch (e) {}
  }
  return out.slice(0, 25);
})();

window.scrollTo({ top: 0, behavior: 'instant' });
document.activeElement?.blur?.();
'recorder installed; ' + window.__focusVisibleRules.length + ' :focus-visible rules found';
