import { existsSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { esc } from '../../../../shared/report/page.mjs';
import { sharp } from './deps.mjs';
import { GROUP_ORDER, loadResults, mode } from './results.mjs';

export const LABEL_H = 30;
const GAP = 8;
const MAX_SHEET_H = 1560;
const LAYOUT = {
  desktop: { cell: 760, maxCols: 2 },
  debug: { cell: 640, maxCols: 2 },
  phone: { cell: 500, maxCols: 3 },
  tablet: { cell: 800, maxCols: 1 },
};

export const labelPng = (text, width) =>
  sharp(Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${LABEL_H}">
      <rect width="100%" height="100%" fill="#1b2a38"/>
      <text x="8" y="20" font-family="Helvetica, Arial, sans-serif" font-size="15" fill="#fff">${esc(text)}</text>
    </svg>`,
  )).png().toBuffer();

function shotOrder(results) {
  const ref = results.find((r) => r.reference) || results[0];
  const order = [];
  const add = (r) => r.steps.forEach((s) => s.tiles.forEach((t) => {
    const name = t.replace(/\.jpg$/, '');
    if (!order.some((o) => o.name === name)) order.push({ name, step: s.id });
  }));
  add(ref);
  results.filter((r) => r !== ref).forEach(add);
  const stepIndex = (id) => {
    const i = ref.steps.findIndex((s) => s.id === id);
    return i < 0 ? 999 : i;
  };
  return order.sort((a, b) => stepIndex(a.step) - stepIndex(b.step) || a.name.localeCompare(b.name));
}

async function block(runDir, shot, results, layout) {
  const have = results.filter((r) => existsSync(path.join(runDir, r.id, `${shot.name}.jpg`)));
  if (!have.length) return null;
  const cols = Math.min(layout.maxCols, have.length);
  const cells = await Promise.all(have.map(async (r) => {
    const { data, info } = await sharp(path.join(runDir, r.id, `${shot.name}.jpg`)).resize({ width: layout.cell }).raw().toBuffer({ resolveWithObject: true });
    return {
      label: await labelPng(`${r.label}  ·  ${shot.name}`, layout.cell),
      img: { input: data, raw: { width: info.width, height: info.height, channels: info.channels } },
      h: info.height,
    };
  }));
  const width = cols * layout.cell + (cols - 1) * GAP;
  const parts = [];
  let y = 0;
  for (let i = 0; i < cells.length; i += cols) {
    const row = cells.slice(i, i + cols);
    const rowH = Math.max(...row.map((c) => c.h));
    row.forEach((c, ci) => {
      const left = ci * (layout.cell + GAP);
      parts.push({ input: c.label, left, top: y }, { ...c.img, left, top: y + LABEL_H });
    });
    y += LABEL_H + rowH + GAP;
  }
  const { data, info } = await sharp({ create: { width, height: y, channels: 3, background: '#d9d9d9' } })
    .composite(parts).raw().toBuffer({ resolveWithObject: true });
  const raw = { width: info.width, height: info.height, channels: info.channels };
  return { buffer: data, raw, width, height: y, shot: shot.name, step: shot.step, targets: have.map((r) => r.id) };
}

async function buildSheets(runDir, group, results) {
  const layout = LAYOUT[group] || LAYOUT.desktop;
  const dir = path.join(runDir, 'sheets', group);
  await mkdir(dir, { recursive: true });
  const sheets = [];
  let pending = [];
  const flush = async () => {
    if (!pending.length) return;
    const width = Math.max(...pending.map((b) => b.width));
    const height = pending.reduce((sum, b) => sum + b.height, 0);
    let top = 0;
    const parts = pending.map((b) => {
      const part = { input: b.buffer, raw: b.raw, left: 0, top };
      top += b.height;
      return part;
    });
    const file = `${String(sheets.length + 1).padStart(3, '0')}-${pending[0].shot}.jpg`;
    await sharp({ create: { width, height, channels: 3, background: '#d9d9d9' } }).composite(parts).jpeg({ quality: 80 }).toFile(path.join(dir, file));
    sheets.push({ group, file: `sheets/${group}/${file}`, step: pending[0].step, shots: pending.map((b) => b.shot), targets: [...new Set(pending.flatMap((b) => b.targets))] });
    pending = [];
  };
  for (const shot of shotOrder(results)) {
    const b = await block(runDir, shot, results, layout);
    if (!b) continue;
    const used = pending.reduce((sum, p) => sum + p.height, 0);
    if (pending.length && (used + b.height > MAX_SHEET_H || pending[0].step !== b.step)) await flush();
    pending.push(b);
  }
  await flush();
  return sheets;
}

function diffProbes(group, results) {
  const ref = results.find((r) => r.reference) || results[0];
  const flags = [];
  const flag = (r, step, kind, detail) => flags.push({ group, target: r.id, step, kind, detail });
  const strict = group === 'desktop' || group === 'debug';

  for (const r of results) {
    if (r.fatal) flag(r, '-', 'fatal', r.fatal);
    if (r.skipped?.length) flag(r, '-', 'skipped-at-cap', r.skipped.join(', '));
    const usual = mode(r.steps.flatMap((s) => s.widths || []));
    const usualBuild = mode(r.steps.map((s) => s.probe?.build?.id).filter(Boolean));
    for (const s of r.steps) {
      if (s.error) flag(r, s.id, 'step-error', s.error);
      if (s.truncated) flag(r, s.id, 'truncated', s.truncated);
      s.notes.forEach((n) => flag(r, s.id, 'note', n));
      const odd = [...new Set((s.widths || []).filter((w) => usual && Math.abs(w - usual) > 1))];
      if (odd.length) flag(r, s.id, 'layout-widened', `the page laid out ${odd.join('/')}px wide against ${usual}px on this device's other pages`);
      if (s.overflowShots?.length) flag(r, s.id, 'overflow-in-state', s.overflowShots.join(', '));
      const p = s.probe;
      if (!p) continue;
      if (p.build && p.build.id !== usualBuild) flag(r, s.id, 'other-theme', `${p.build.name} draws this page; ${usualBuild} draws the rest`);
      if (p.overflowX) flag(r, s.id, 'horizontal-overflow', p.offenders.map((o) => `${o.el} (right edge ${o.right})`).join('; ') || 'no unclipped element found past the edge');
      if (p.viewport.screenW && r.target?.touch && p.viewport.w > p.viewport.screenW + 1) {
        flag(r, s.id, 'wider-than-screen', `layout ${p.viewport.w}px on a ${p.viewport.screenW}px screen`);
      }
      if (p.broken.length) flag(r, s.id, 'broken-images', p.broken.join(' '));
      for (const [k, f] of Object.entries(p.fonts)) if (f && f.loaded === false) flag(r, s.id, 'font-not-loaded', `${k}: ${f.family}`);
      if (p.errors.length) flag(r, s.id, 'js-errors', p.errors.join(' | '));

      const refProbe = ref.steps.find((x) => x.id === s.id)?.probe;
      if (r === ref || !refProbe || group === 'debug') continue;
      const refSections = new Map(refProbe.sections.map((x) => [x.id, x]));
      const mine = new Map(p.sections.map((x) => [x.id, x]));
      for (const [id, a] of refSections) {
        const b = mine.get(id);
        if (!b) {
          flag(r, s.id, 'section-missing', id);
          continue;
        }
        const ratio = b.h / a.h;
        const off = strict ? Math.abs(b.h - a.h) > Math.max(24, a.h * 0.08) : ratio < 0.65 || ratio > 1.5;
        if (off) flag(r, s.id, 'section-height', `${id}: ${b.h}px vs ${a.h}px on ${ref.id}`);
      }
      for (const id of mine.keys()) if (!refSections.has(id)) flag(r, s.id, 'section-extra', id);
      for (const [sel, a] of Object.entries(refProbe.elements)) {
        const b = p.elements[sel];
        if (b && a.visible !== b.visible && sel !== 'iframe') flag(r, s.id, 'element-count', `${sel}: ${b.visible} visible vs ${a.visible} on ${ref.id}`);
      }
      const refClipped = new Set(refProbe.clipped.map((c) => c.el));
      const newClipped = p.clipped.filter((c) => !refClipped.has(c.el));
      if (newClipped.length) flag(r, s.id, 'clipped-text', newClipped.map((c) => `${c.el} "${c.text}"`).join('; '));
    }
  }
  return flags;
}

export async function buildContactSheets(runDir) {
  const results = await loadResults(runDir);
  if (!results.length) throw new Error(`No results in ${runDir}`);
  await rm(path.join(runDir, 'sheets'), { recursive: true, force: true });
  const groups = GROUP_ORDER.map((group) => [group, results.filter((r) => r.group === group)]).filter(([, members]) => members.length);
  const sheets = (await Promise.all(groups.map(([group, members]) => buildSheets(runDir, group, members)))).flat();
  const flags = groups.flatMap(([group, members]) => diffProbes(group, members));
  await writeFile(path.join(runDir, 'sheets.json'), JSON.stringify(sheets, null, 1));
  await writeFile(path.join(runDir, 'probe-diff.json'), JSON.stringify(flags, null, 1));
  return { sheets, flags };
}
