export const DEFAULT_TARGETS = ['mac-safari', 'win-chrome', 'iphone', 'galaxy', 'win-firefox', 'win-edge', 'iphone-prev', 'ipad'];

export const TARGETS = [
  { id: 'win-chrome', label: 'Windows 11 Chrome', name: 'Chrome on Windows', group: 'desktop', tier: 'full', reference: true,
    caps: { browserName: 'Chrome', browserVersion: 'latest', os: 'Windows', osVersion: '11' } },
  { id: 'mac-safari', label: 'macOS Safari (this Mac)', name: 'Safari on Mac', group: 'desktop', tier: 'full', local: 'safari' },
  { id: 'win-firefox', label: 'Windows 11 Firefox', name: 'Firefox on Windows', group: 'desktop', tier: 'short',
    caps: { browserName: 'Firefox', browserVersion: 'latest', os: 'Windows', osVersion: '11' } },
  { id: 'win-edge', label: 'Windows 11 Edge', name: 'Edge on Windows', group: 'desktop', tier: 'short',
    caps: { browserName: 'Edge', browserVersion: 'latest', os: 'Windows', osVersion: '11' } },
  { id: 'iphone', group: 'phone', tier: 'full', reference: true, touch: true, pick: 'newest-iphone', browserName: 'safari' },
  { id: 'galaxy', group: 'phone', tier: 'full', touch: true, pick: 'newest-galaxy', browserName: 'chrome' },
  { id: 'iphone-prev', group: 'phone', tier: 'short', touch: true, pick: 'previous-ios-iphone', browserName: 'safari' },
  { id: 'ipad', group: 'tablet', tier: 'short', reference: true, touch: true, pick: 'newest-ipad', browserName: 'safari' },
  { id: 'debug-desktop', label: 'Chrome on this Mac, 1440px (dry run)', group: 'debug', tier: 'full', local: 'chrome' },
  { id: 'debug-phone', label: 'Chrome on this Mac, 390px phone emulation (dry run)', group: 'debug', tier: 'full',
    local: 'chrome', touch: true, emulate: { width: 390, height: 844, pixelRatio: 3 } },
];

export const isCloud = (target) => !target.local;

const num = (v) => parseFloat(v) || 0;
const model = (name) => num((name.match(/(\d+)/) || [])[1]);
const byOsThenModel = (a, b) => num(b.os_version) - num(a.os_version) || model(b.device) - model(a.device);

const PICKERS = {
  'newest-iphone': (list) =>
    list.filter((b) => b.os === 'ios' && /^iPhone \d+( Pro)?$/.test(b.device)).sort(byOsThenModel)[0],
  'newest-galaxy': (list) =>
    list.filter((b) => b.os === 'android' && /^Samsung Galaxy S\d+$/.test(b.device)).sort(byOsThenModel)[0],
  'previous-ios-iphone': (list) => {
    const phones = list.filter((b) => b.os === 'ios' && /^iPhone \d+$/.test(b.device));
    const latest = Math.max(...list.filter((b) => b.os === 'ios').map((b) => Math.floor(num(b.os_version))));
    return phones
      .filter((b) => Math.floor(num(b.os_version)) === latest - 1)
      .sort((a, b) => model(a.device) - model(b.device))[0];
  },
  'newest-ipad': (list) => {
    const pads = list.filter((b) => b.os === 'ios' && /^iPad/.test(b.device));
    const rank = (b) => (/^iPad \d+th/.test(b.device) ? 0 : /Air/.test(b.device) ? 1 : 2);
    return pads.sort((a, b) => num(b.os_version) - num(a.os_version) || rank(a) - rank(b) || model(b.device) - model(a.device))[0];
  },
};

export function targetsById(ids) {
  const unknown = ids.filter((id) => !TARGETS.some((t) => t.id === id));
  if (unknown.length) {
    throw new Error(`Unknown target ${unknown.join(', ')}. Known: ${TARGETS.map((t) => t.id).join(', ')}`);
  }
  return ids.map((id) => TARGETS.find((t) => t.id === id));
}

export function resolveTargets(targets, browsers) {
  const real = browsers.filter((b) => b.real_mobile);
  return targets.map((t) => {
    if (!t.pick) return t;
    const hit = PICKERS[t.pick](real);
    if (!hit) throw new Error(`No BrowserStack device matched "${t.pick}"`);
    return {
      ...t,
      label: `${hit.device}, ${hit.os === 'ios' ? 'iOS' : 'Android'} ${hit.os_version}`,
      caps: { browserName: t.browserName, deviceName: hit.device, osVersion: hit.os_version, realMobile: 'true' },
    };
  });
}
