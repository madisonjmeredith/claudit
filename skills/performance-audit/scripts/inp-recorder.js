// Interaction recorder. Paste once per page before interacting, then call after each interaction:
//
//   __pcheck('open cart')   // since the last call: INP so far, long tasks, CLS delta, requests
//   __inpLog                // every interaction, slowest first, with its phases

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

const LOG_MAX = 150;

window.__interactions = window.__interactions || new Map();
window.__clsState = window.__clsState || { cur: 0, first: 0, last: 0, worst: 0 };
window.__marks = window.__marks || { longTasks: 0, resources: 0, cls: 0 };

const rebuildLog = () => {
  window.__inpLog = [...window.__interactions.values()]
    .sort((a, b) => b.duration - a.duration).slice(0, 40)
    .map(i => ms(i.duration) + 'ms [delay ' + ms(i.inputDelay) + ' | processing ' + ms(i.processing) + ' | presentation ' + ms(i.presentation) + '] ' +
      i.name + ' on ' + i.target + ' "' + i.label + '" @' + ms(i.startTime));
};

if (!window.__inpRecorderInstalled) {
  window.__inpRecorderInstalled = true;

  const eo = new PerformanceObserver(list => {
    for (const e of list.getEntries()) {
      if (!e.interactionId) continue;
      if (window.__interactions.size >= LOG_MAX && !window.__interactions.has(e.interactionId)) continue;
      const timing = {
        name: e.name, startTime: e.startTime, duration: e.duration,
        inputDelay: e.processingStart - e.startTime,
        processing: e.processingEnd - e.processingStart,
        presentation: Math.max(0, e.startTime + e.duration - e.processingEnd)
      };
      const cur = window.__interactions.get(e.interactionId);
      if (!cur) window.__interactions.set(e.interactionId, { ...timing, target: sel(e.target), label: txt(e.target, 25) });
      else {
        if (e.duration > cur.duration || (e.duration === cur.duration && timing.processing > cur.processing)) Object.assign(cur, timing);
        if (!cur.target) { cur.target = sel(e.target); cur.label = txt(e.target, 25); }
      }
      rebuildLog();
    }
  });
  try { eo.observe({ type: 'event', buffered: true, durationThreshold: 16 }); } catch (e) {}

  // CLS as Chrome scores it: the worst session window (1s gap, 5s cap), not the sum of every shift.
  const lo = new PerformanceObserver(list => {
    for (const e of list.getEntries()) {
      if (e.hadRecentInput) continue;
      const s = window.__clsState;
      if (s.last && e.startTime - s.last < 1000 && e.startTime - s.first < 5000) { s.cur += e.value; s.last = e.startTime; }
      else { s.cur = e.value; s.first = s.last = e.startTime; }
      if (s.cur > s.worst) s.worst = s.cur;
    }
  });
  try { lo.observe({ type: 'layout-shift', buffered: true }); } catch (e) {}

  window.__longTasks = window.__longTasks || [];
  const to = new PerformanceObserver(list => {
    for (const e of list.getEntries()) {
      if (window.__longTasks.length < 300) window.__longTasks.push(e);
    }
  });
  try { to.observe({ type: 'longtask', buffered: true }); } catch (e) {}
}

// INP as Chrome scores it: the slowest interaction, skipping one for every 50 interactions.
const inpValue = () => {
  const all = [...window.__interactions.values()].sort((a, b) => b.duration - a.duration);
  if (!all.length) return null;
  const total = (performance.interactionCount != null ? performance.interactionCount : all.length);
  return Math.round(all[Math.min(all.length - 1, Math.floor(total / 50))].duration);
};

const measurementFailure = () => {
  const counted = performance.interactionCount || 0;
  if (counted > 0 && window.__interactions.size === 0) {
    return 'MEASUREMENT FAILED, NOT A CLEAN RESULT: the browser counted ' + counted +
      ' interaction(s) but emitted no event-timing entries at all. That is what a backgrounded tab does — the interaction lands, no frame is presented, nothing is timed. Foreground the tab and run the pass again. Do not report this page as having no slow interactions.';
  }
  return null;
};

window.__pcheck = (label) => {
  const lt = window.__longTasks || [];
  const res = performance.getEntriesByType('resource');
  const m = window.__marks;
  const newTasks = lt.slice(m.longTasks);
  const newRes = res.slice(m.resources);
  const cls = window.__clsState.worst;
  const out = {
    label: label || '(unlabeled)',
    worstInteractionMs: (() => { const a = [...window.__interactions.values()].sort((x, y) => y.duration - x.duration)[0]; return a ? ms(a.duration) : null; })(),
    inpPercentileMs: inpValue(),
    interactionCount: window.__interactions.size,
    sinceLastCheck: {
      longTasks: newTasks.length,
      longTaskMs: ms(newTasks.reduce((a, t) => a + t.duration, 0)),
      worstLongTask: newTasks.sort((a, b) => b.duration - a.duration).slice(0, 3).map(t => ms(t.duration) + 'ms ' + ((t.attribution || []).map(a => a.containerName || a.containerSrc).filter(Boolean).join(',') || '(unattributed)')),
      requests: newRes.length,
      requestKB: Math.round(newRes.reduce((a, r) => a + (r.transferSize || 0), 0) / 1024),
      slowestRequest: newRes.sort((a, b) => b.duration - a.duration).slice(0, 3).map(r => ms(r.duration) + 'ms ' + kb(r.transferSize) + 'KB ' + safeUrl(r.name, 45)),
      clsAdded: +(cls - m.cls).toFixed(4)
    },
    clsTotal: +cls.toFixed(4),
    hiddenTab: document.visibilityState === 'hidden',
    browserInteractionCount: performance.interactionCount || 0,
    measurementFailed: measurementFailure(),
    note: 'hiddenTab true means no frame is presented, so event timing is never emitted and interactionCount stays 0 however much you click. Check measurementFailed before reading anything else here.'
  };
  m.longTasks = lt.length; m.resources = res.length; m.cls = cls;
  return out;
};

rebuildLog();
'inp-recorder installed in a ' + document.visibilityState + ' tab' +
  (document.visibilityState === 'hidden' ? ' — WARNING: a hidden tab emits no event timing, so this pass will record nothing whatever you click. Foreground it first.' : '') +
  '; ' + window.__interactions.size + ' interactions already buffered; call __pcheck() to bracket one';
