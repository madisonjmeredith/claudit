import { existsSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { TARGETS } from './devices.mjs';
import { readJson } from './paths.mjs';

export const GROUP_ORDER = ['desktop', 'phone', 'tablet', 'debug'];

export function mode(values) {
  const counts = new Map();
  for (const v of values) counts.set(v, (counts.get(v) || 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

export async function loadResults(dir) {
  if (!existsSync(dir)) throw new Error(`No run at ${dir}`);
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const r = await readJson(path.join(dir, entry.name, 'result.json'), null);
    if (!r) continue;
    const target = { ...TARGETS.find((t) => t.id === entry.name), ...r.target };
    out.push({
      ...r,
      id: entry.name,
      target,
      group: target.group || 'debug',
      reference: !!target.reference,
      label: target.label || entry.name,
    });
  }
  const rank = (r) => {
    const i = TARGETS.findIndex((t) => t.id === r.id);
    return i < 0 ? 99 : i;
  };
  return out.sort((a, b) => GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group) || rank(a) - rank(b));
}

const BROWSERS = [
  [/Edg\/(\d+)/, 'Edge'],
  [/Firefox\/(\d+)/, 'Firefox'],
  [/SamsungBrowser\/(\d+)/, 'Samsung Internet'],
  [/CriOS\/(\d+)/, 'Chrome'],
  [/Chrome\/(\d+)/, 'Chrome'],
  [/Version\/(\d+(?:\.\d+)?).*Safari/, 'Safari'],
];

export function browserOf(r) {
  const ua = r.steps.find((s) => s.probe)?.probe.ua || '';
  for (const [re, name] of BROWSERS) {
    const m = ua.match(re);
    if (m) return `${name} ${m[1]}`;
  }
  return r.browserstack?.browser || 'unknown';
}

export function deviceOf(r) {
  if (r.browserstack?.device) return `${r.browserstack.device}, ${r.browserstack.os.replace(/^ios/, 'iOS').replace(/^android/, 'Android')}`;
  if (r.target.caps?.deviceName) return `${r.target.caps.deviceName}, ${r.target.caps.osVersion}`;
  if (r.target.caps?.os) return `${r.target.caps.os} ${r.target.caps.osVersion}`;
  if (r.id === 'mac-safari') return 'Mac (run locally, not on BrowserStack)';
  return r.label;
}

export const widthOf = (r) => mode(r.steps.filter((s) => s.probe).map((s) => s.probe.viewport.w));
export const shotCount = (r) => r.steps.reduce((n, s) => n + s.tiles.length, 0);
export const shortLabel = (r) => r.target.name || String(r.label).split(',')[0];
