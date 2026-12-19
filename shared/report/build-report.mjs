#!/usr/bin/env node
// Builds an audit's report page from its Markdown draft.
//
//   node build-report.mjs <draft.md> <out folder> [--fragment]
//
// shared/report.md defines the draft's shape.

import { readFileSync } from 'node:fs';
import { AUDITS, OWNERS } from './audits.mjs';
import { parseArgs, plural } from '../scripts/lib.mjs';
import { badge, esc, findLogo, page, writePage } from './page.mjs';

const STATUS = { 'Client decision': 'decision', Fixed: 'ok', 'Partly fixed': 'next', Open: 'first' };
const PROGRESS = ['Fixed', 'Partly fixed', 'Open'];
const STATUS_PREFIX = new RegExp(`^(${Object.keys(STATUS).join('|')}):\\s+`);
const CRITERIA = /^\d\.\d\.\d{1,2}(, \d\.\d\.\d{1,2})*$/;
const ABBREVIATION = /(?:^|[\s(])(?:(?:[A-Za-z]\.)+|(?:vs|Inc|Co|Ltd|No|St|Dr|Mr|Mrs|Ms|Jr|approx)\.)$/;

const { _: [src, out], fragment } = parseArgs(process.argv.slice(2));
if (!src || !out) {
  console.error('usage: build-report.mjs <draft.md> <out folder> [--fragment]');
  process.exit(2);
}

const problems = [];
const { meta, blocks, colophon } = parse(typographic(readFileSync(src, 'utf8')));
const audit = AUDITS[meta.audit];
if (!audit) {
  problems.push(`front matter's "audit" is "${meta.audit || ''}"; it has to be one of ${Object.keys(AUDITS).join(', ')}`);
  fail();
}

const ranked = !audit.levels;
for (const k of ['client', 'reviewed', 'dek', ...audit.facts.map(f => f[0]), ...(ranked ? ['stat1', 'stat2'] : [])]) {
  if (!meta[k]) problems.push(`front matter is missing "${k}"`);
}

const find = title => blocks.find(b => norm(b.title) === norm(title));
let rank = 0;
const fixes = title => (find(title)?.items || []).map(i => ({ ...i, rank: ++rank }));

const SECTIONS = [
  ...(audit.gauges ? [{ id: 'experience', title: 'What visitors experience', required: true, render: experienceSection, parts: ['Where the wait goes', 'What the page carries'] }] : []),
  ...(ranked ? [
    { id: 'fix-first', title: 'Fix first', tone: 'first', badge: 'Biggest effect', items: fixes('Fix first'), render: fixSection },
    { id: 'fix-next', title: 'Fix next', tone: 'next', badge: 'Worth doing', items: fixes('Fix next'), render: fixSection },
  ] : audit.levels.map(l => ({ ...l, render: levelSection }))),
  ...(meta.bundled ? [{ id: 'bundled', title: meta.bundled, required: true, render: bundledSection }] : []),
  { id: 'decisions', title: 'Your decisions', render: decisionSection },
  { id: 'checked', title: 'How we checked', required: true, render: checkedSection, parts: [...(audit.bars ? ['The numbers'] : []), 'Checked and found fine', 'Not ours to fix'] },
];
const titles = SECTIONS.flatMap(s => [s.title, ...(s.parts || [])]);
for (const b of blocks) if (!titles.some(t => norm(t) === norm(b.title))) problems.push(`"${b.title}" isn't a section of this report. The sections are: ${titles.join(', ')}`);
for (const s of SECTIONS) if (s.required && !find(s.title)) problems.push(`no "${s.title}" section`);
const main = SECTIONS.filter(s => s.tone);
if (!main.some(s => find(s.title))) problems.push(`no ${main.map(s => `"${s.title}"`).join(' or ')} section`);

const sections = SECTIONS.map(s => ({ ...s, block: find(s.title) })).filter(s => s.block);
const decisions = find('Your decisions');
if (!decisions && blocks.some(b => b.items.some(i => status(i.text).name === 'Client decision'))) {
  problems.push('an entry is marked "Client decision:" but there\'s no "Your decisions" section');
}
const body = sections.map(s => s.render(s));
const toc = sections.map(s => [s.id, s.title]);
const targets = new Set([...toc.map(t => t[0]), ...sections.flatMap(s => s.items || []).map(i => `fix-${i.rank}`)]);
const cards = [
  ...(ranked ? ['stat1', 'stat2'].filter(k => meta[k]).map(stat) : []),
  ...sections.filter(s => s.note).map(s => ({ href: s.id, tone: s.tone, label: s.title, value: s.block.items.length, note: s.note, link: 'View section' })),
  ...(decisions ? [{ href: 'decisions', tone: 'decision', label: 'Your decisions', value: decisions.items.length, note: `Waiting on ${meta.client}`, link: 'View section' }] : []),
];

if (problems.length) fail();

const title = `${meta.client} ${audit.title}`;
const logo = findLogo(out);
writePage(out, page({
  client: meta.client, title, accent: audit.accent, eyebrow: audit.eyebrow, dek: meta.dek,
  facts: [['Reviewed', meta.reviewed], ...audit.facts.map(([k, label]) => [k === 'build' ? meta.buildlabel || label : label, meta[k]])],
  cards, toc, body, colophon, logo, fragment: Boolean(fragment),
}).replace(/\n{3,}/g, '\n\n'), { icon: audit.icon, title, logo });

function fail() {
  console.error('The draft breaks the report\'s shape:\n' + [...new Set(problems)].map(p => '  - ' + p).join('\n'));
  process.exit(1);
}

function stat(k) {
  const [value, label, note, href, tone] = meta[k].split('|').map(s => s.trim());
  if (!value || !label || !note || !href || !['first', 'next', 'ok'].includes(tone)) problems.push(`${k} isn't "value | label | note | target id | first, next, or ok"`);
  if (label?.length > 18) problems.push(`${k}'s label "${label}" is over 18 characters and will wrap on the card`);
  if (href && !targets.has(href)) problems.push(`${k} links to "${href}", which isn't in the report. The targets are: ${[...targets].join(', ')}`);
  return { href, tone, label, value, note, link: /^fix-\d+$/.test(href) ? 'View the fix' : 'View section' };
}

// ---------- sections ----------

function heading({ title, tone, badge: text }, items, one, many) {
  const names = items.map(i => status(i.text).name);
  const count = names.some(n => PROGRESS.includes(n)) ? `${names.filter(n => n === 'Fixed').length} of ${items.length} fixed` : plural(items.length, one, many);
  return `      <h2>${esc(title)} ${badge(tone, text)} <span class="count">${count}</span></h2>`;
}

function fixSection(section) {
  return `
    <section id="${section.id}">
${heading(section, section.items, 'fix', 'fixes')}
      <ol class="findings">
${section.items.map(fixItem).join('\n')}
      </ol>
    </section>`;
}

function fixItem({ text, more, rank }) {
  const m = text.match(/^\[([\w, -]+)\]\s+(.*)$/s);
  const kinds = m ? m[1].split(',').map(k => k.trim()) : [];
  if (!kinds.length || kinds.some(k => !audit.kinds[k])) problems.push(`fix ${rank} doesn't start with one of ${Object.keys(audit.kinds).map(k => `[${k}]`).join(', ')}`);
  return entry({ text: m ? m[2] : text, more }, {
    id: `fix-${rank}`, kind: `${rank} · ${kinds.map(k => audit.kinds[k] || k).join(' · ')}`,
    chip: c => OWNERS.includes(c), chipClass: 'owner',
    missing: lead => `fix "${lead}" has no owner after its lead sentence. The owners are: ${OWNERS.map(o => `(${o})`).join(', ')}`,
  });
}

function levelSection(section) {
  const { id, title, block } = section;
  const loose = block.items.filter(i => i.group === undefined);
  if (loose.length) problems.push(`${title} has ${plural(loose.length, 'finding')} above its first **group** line`);
  const groups = block.groups.map((g, i) => {
    const items = block.items.filter(x => x.group === i);
    if (!items.length) problems.push(`${title}'s group "${g}" is empty`);
    const rows = items.map(x => contrastRow(x.text)).filter(Boolean);
    const shares = items.map(x => photoShare(x.text)).filter(Boolean);
    const rest = items.filter(x => !contrastRow(x.text) && !photoShare(x.text));
    return `      <h3>${esc(g)}</h3>
${rows.length ? `      <p class="figure-note">Each swatch is the real pair of colors, at the real values.</p>
      <ul class="contrast-list">
${rows.map(contrastItem).join('\n')}
      </ul>` : ''}
${shares.length ? `      <div class="tiles">
        <h4>Text over photographs</h4>
        <p class="scale-note">How much of each text’s background falls short of the contrast it needs, from 0 to 100%.</p>
${shares.map(x => bar(x.label, x.pct, `${x.pct}%`, '')).join('\n')}
      </div>` : ''}
${rest.length ? `      <ol class="findings">
${rest.map(x => entry(x, { chip: c => CRITERIA.test(c), chipClass: 'sc', missing: lead => `finding "${lead}" has no success criterion after its lead sentence, like (2.1.1)` })).join('\n')}
      </ol>` : ''}`;
  }).join('\n');
  return `
    <section id="${id}">
${heading(section, block.items, 'finding')}
${groups}
    </section>`;
}

function bundledSection({ id, title, block }) {
  return `
    <section id="${id}">
      <h2>${esc(title)}</h2>
${block.paras.map(p => `      <p>${inline(p)}</p>`).join('\n')}
      <ol class="findings">
${block.items.map(i => entry(i)).join('\n')}
      </ol>
    </section>`;
}

function decisionSection({ id }) {
  return `
    <section id="${id}">
      <h2>Your decisions <span class="count">${decisions.items.length} waiting</span></h2>
      <ol class="findings">
${decisions.items.map(i => entry(i)).join('\n')}
      </ol>
    </section>`;
}

function checkedSection({ id, block }) {
  const numbers = audit.bars && find('The numbers'), fine = find('Checked and found fine'), notOurs = find('Not ours to fix');
  return `
    <section class="lede-block" id="${id}">
      <h2>How we checked</h2>
${flow(block.content, '      ')}
${numbers ? numbersBlock(numbers) : ''}
${fine ? `      <h3>Checked and found fine</h3>\n${flow(fine.content, '      ')}` : ''}
${notOurs ? `      <h3>Not ours to fix</h3>\n${flow(notOurs.content, '      ')}` : ''}
    </section>`;
}

// ---------- entries ----------

function entry({ text, more }, { id, kind, chip: isChip, chipClass, missing } = {}) {
  const s = status(text);
  const { lead, chip, body } = splitLead(s.text, isChip);
  if (missing && !chip) problems.push(missing(lead));
  const content = [...(body ? [{ p: body }] : []), ...more];
  return `        <li${id ? ` id="${id}"` : ''}>
${kind ? `          <p class="kind">${esc(kind)}</p>` : ''}
${s.name ? `          ${badge(STATUS[s.name], s.name)}` : ''}
          <p class="lead">${inline(lead)}${chip ? ` <span class="${chipClass}">${esc(chip)}</span>` : ''}</p>
${flow(content, '          ')}
        </li>`.replace(/\n{2,}/g, '\n');
}

function status(text) {
  const m = text.replace(/^\[[\w, -]+\]\s+/, '').match(STATUS_PREFIX);
  return m ? { name: m[1], text: text.replace(m[0], '') } : { text };
}

function splitLead(text, isChip) {
  if (isChip) {
    for (const m of text.matchAll(/[.!?]\s+\(([^)]+)\)(?:\s+|$)/g)) {
      if (isChip(m[1])) return { lead: text.slice(0, m.index + 1), chip: m[1], body: text.slice(m.index + m[0].length).trim() };
    }
  }
  for (const m of text.matchAll(/[.!?](?:\s+|$)/g)) {
    const lead = text.slice(0, m.index + 1);
    if (!ABBREVIATION.test(lead)) return { lead, chip: null, body: text.slice(m.index + m[0].length).trim() };
  }
  return { lead: text, chip: null, body: '' };
}

function flow(content, indent) {
  const parts = [];
  for (const c of content) {
    if (c.li === undefined) parts.push(`${indent}<p>${inline(c.p)}</p>`);
    else if (Array.isArray(parts.at(-1))) parts.at(-1).push(c.li);
    else parts.push([c.li]);
  }
  return parts.map(x => (Array.isArray(x) ? `${indent}<ul class="plain-list">\n${x.map(i => `${indent}  <li>${inline(i)}</li>`).join('\n')}\n${indent}</ul>` : x)).join('\n');
}

// ---------- figures ----------

function bar(label, pct, value, cls, mark) {
  return `        <div class="bar-row">
          <span class="bar-label">${inline(label)}</span>
          <span class="bar-track"><span class="bar-fill${cls ? ` ${cls}` : ''}" style="width: ${round(Math.max(0, Math.min(100, pct)))}%;"></span>${mark === undefined ? '' : `<span class="bar-mark" style="left: ${mark}%;"></span>`}</span>
          <span class="bar-val">${esc(value)}</span>
        </div>`;
}

function numbersBlock(b) {
  const rows = b.items.map(({ text }) => {
    const m = text.match(/^(.+?):\s+(.+?)\s+\(healthy at (\d+(?:\.\d+)?)%\)$/);
    const pct = m && Number((m[2].match(/(\d+(?:\.\d+)?)%(?!.*\d%)/) || [])[1]);
    if (!m || !Number.isFinite(pct)) { problems.push(`bar "${text}" isn't "Label: value% (healthy at N%)"`); return ''; }
    const [, label, value, mark] = m;
    if (!audit.bars.some(x => norm(x) === norm(label))) problems.push(`bar "${label}" isn't one of this audit's bars: ${audit.bars.join(', ')}`);
    const over = /^over\b/i.test(value) || pct > 100;
    return bar(label, over ? 100 : pct, `${/^over\b/i.test(value) ? '>' : ''}${fmtPct(pct)}`, !over && pct >= Number(mark) ? 'bar-fill--ok' : '', mark);
  });
  return `      <h3>The numbers</h3>
      <div class="tiles">
        <p class="scale-note">Each bar is a share, from 0 to 100%. The black line is where we consider it healthy; green is on the right side of it.</p>
${rows.join('\n')}
${b.paras.map(p => `        <p class="tiles-note">${inline(p)}</p>`).join('\n')}
      </div>`;
}

function experienceSection({ id, block: experience }) {
  const lab = /^none\b/i.test(meta.field || '');
  const gauges = experience.items.map(i => gauge(i, lab)).filter(Boolean);
  const core = gauges.filter(g => g.core);
  const passing = core.every(g => g.rating === 'good');
  const chip = lab ? '' : badge(passing ? 'ok' : 'first', passing ? 'Passing' : 'Failing');
  return `
    <section id="${id}">
      <h2>What visitors experience ${chip}</h2>
${experience.paras.map(p => `      <p class="figure-note">${inline(p)}</p>`).join('\n')}
      <ul class="gauges">
${gauges.map(g => g.html).join('\n')}
      </ul>
${stack()}
${weight()}
    </section>`;
}

function gauge({ text, more }, lab) {
  const m = text.match(/^(\w+):\s+([\d.]+)(?:\s*(s|ms))?(?:\s+\(lab ([\d.]+)(?:\s*(s|ms))?\))?(?:\.\s+(.*))?\.?$/s);
  const g = m && audit.gauges[m[1]];
  if (!g) { problems.push(`gauge "${text}" isn't "LCP: 4.31 s (lab 1.85 s). What it means." with one of ${Object.keys(audit.gauges).join(', ')}`); return null; }
  const convert = (v, unit) => Number(v) * (g.unit === 's' && unit === 'ms' ? 0.001 : g.unit === 'ms' && unit === 's' ? 1000 : 1);
  const value = convert(m[2], m[3]), labValue = m[4] && convert(m[4], m[5]);
  if (g.unit && !m[3]) problems.push(`gauge "${m[1]}" has no unit; write s or ms`);
  const rating = value <= g.good ? 'good' : value <= g.poor ? 'ni' : 'poor';
  const at = v => round(Math.min(98, (v / g.max) * 100));
  const zone = (cls, from, to) => `<span class="zone zone--${cls}" style="width: ${round(((to - from) / g.max) * 100)}%;"></span>`;
  const unit = g.unit ? `\u00a0${g.unit}` : '';
  const tone = { good: ['ok', 'Good'], ni: ['next', 'Needs work'], poor: ['first', 'Poor'] }[rating];
  const notes = [m[6], ...more.map(x => x.p || x.li)].filter(Boolean);
  return { core: g.core !== false, rating, html: `        <li class="gauge">
          <div class="gauge-head"><span class="gauge-name">${esc(g.name)} <span class="term">${m[1]}</span></span>${badge(...tone)}</div>
          <div class="gauge-track">${zone('good', 0, g.good)}${zone('ni', g.good, g.poor)}${zone('poor', g.poor, g.max)}<span class="gauge-marker" style="left: ${at(value)}%;"></span>${labValue === undefined ? '' : `<span class="gauge-marker gauge-marker--lab" style="left: ${at(labValue)}%;"></span>`}</div>
          <div class="gauge-foot"><span class="gauge-val gauge-val--${rating}">${esc(m[2])}${esc(m[3] ? `\u00a0${m[3]}` : '')}</span><span class="gauge-scale">${lab ? 'lab test' : 'real visits'}${m[4] ? ` · lab ${esc(m[4])}${esc(m[5] ? `\u00a0${m[5]}` : '')}` : ''} · good up to ${g.good}${unit} · poor over ${g.poor}${unit}</span></div>
${notes.map(n => `          <p class="gauge-note">${inline(n)}</p>`).join('\n')}
        </li>`.replace(/\n{2,}/g, '\n') };
}

function stack() {
  const b = find('Where the wait goes');
  if (!b) return '';
  const parts = b.items.map(({ text }) => {
    const m = text.match(/^(.+?):\s+([\d.]+)\s*(s|ms)$/);
    if (!m) { problems.push(`"${text}" under "Where the wait goes" isn't "Server response: 0.9 s"`); return { label: text, s: 0 }; }
    return { label: m[1], s: Number(m[2]) * (m[3] === 'ms' ? 0.001 : 1) };
  });
  if (parts.length !== 4) problems.push(`"Where the wait goes" has ${parts.length} parts; the wait for the main content always has four`);
  const total = parts.reduce((a, p) => a + p.s, 0) || 1;
  return `      <div class="tiles">
        <h4>Where the wait goes</h4>
        <p class="scale-note">The four stages of the main content appearing, ${total.toFixed(1)} s in all.</p>
        <div class="stack">${parts.map((p, i) => `<span class="seg seg--${i + 1}" style="width: ${round((p.s / total) * 100)}%;">${p.s / total >= 0.12 ? `${p.s.toFixed(1)}s` : ''}</span>`).join('')}</div>
        <ul class="stack-key">
${parts.map((p, i) => `          <li><span class="key-dot seg--${i + 1}"></span>${esc(p.label)}, ${p.s.toFixed(1)} s</li>`).join('\n')}
        </ul>
${b.paras.map(p => `        <p class="tiles-note">${inline(p)}</p>`).join('\n')}
      </div>`;
}

function weight() {
  const b = find('What the page carries');
  if (!b) return '';
  const rows = b.items.map(({ text }) => {
    const m = text.match(/^(.+?):\s+([\d.,]+)\s*(KB|MB)(\s+\(own\))?$/);
    if (!m) { problems.push(`"${text}" under "What the page carries" isn't "Some app: 568 KB" or "Your theme: 346 KB (own)"`); return { label: text, kb: 0, value: '' }; }
    return { label: m[1], kb: Number(m[2].replace(/,/g, '')) * (m[3] === 'MB' ? 1000 : 1), value: `${m[2]} ${m[3]}`, own: Boolean(m[4]) };
  });
  const max = Math.max(...rows.map(r => r.kb), 1);
  return `      <div class="tiles">
        <h4>What the page carries</h4>
        <p class="scale-note">Downloaded on a first visit. Blue is the site’s own; gold is somebody else’s code.</p>
${rows.map(r => bar(r.label, (r.kb / max) * 100, r.value, r.own ? 'bar-fill--own' : 'bar-fill--other')).join('\n')}
${b.paras.map(p => `        <p class="tiles-note">${inline(p)}</p>`).join('\n')}
      </div>`;
}

function contrastRow(text) {
  const m = status(text).text.match(/^(.+?):\s+(#[0-9a-f]{6}) on (#[0-9a-f]{6}),\s+([\d.]+):1 \(needs ([\d.]+):1\)(\s+regular)?\.?$/i);
  return m && { name: m[1], fg: m[2], bg: m[3], ratio: Number(m[4]), needs: Number(m[5]), regular: Boolean(m[6]) };
}

function photoShare(text) {
  const m = status(text).text.match(/^(.+?):\s+([\d.]+)% over a photo \(needs [\d.]+:1\)\.?$/);
  return m && { label: m[1], pct: Number(m[2]) };
}

function contrastItem({ name, fg, bg, ratio, needs, regular }) {
  const real = contrastRatio(fg, bg);
  if (Math.abs(real - ratio) > 0.05) problems.push(`"${name}" says ${ratio}:1, but ${fg} on ${bg} is ${real.toFixed(2)}:1`);
  const sample = (name.match(/“([^”]+)”/) || [])[1] || 'Sample text';
  const measured = `${ratio.toFixed(2)}:1`;
  return `        <li class="contrast-row">
          <div class="swatch${regular ? ' swatch--regular' : ''}" style="background: ${bg}; color: ${fg};">${esc(sample)}</div>
          <div class="contrast-meta">
            <span class="contrast-name">${esc(name)}</span>
            <span class="ratio">measured ${ratio >= needs ? `<span class="ok">${measured}</span>` : `<b>${measured}</b>`} &middot; needs ${needs}:1</span>
          </div>
        </li>`;
}

function contrastRatio(a, b) {
  const lum = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// ---------- parsing ----------

function parse(md) {
  const lines = md.split('\n');
  const meta = {};
  let i = 0;
  if (lines[0] === '---') {
    for (i = 1; i < lines.length && lines[i] !== '---'; i++) {
      const m = lines[i].match(/^(\w+):\s*(.*)$/);
      if (m) meta[m[1]] = m[2].trim();
    }
    i++;
  }
  const blocks = [], colophon = [];
  let block = null, item = null, group, inColophon = false;
  for (; i < lines.length; i++) {
    const line = lines[i];
    if (inColophon) { if (line.trim()) colophon.push(line.trim()); continue; }
    if (line.trim() === '---') { inColophon = true; continue; }
    let m;
    if ((m = line.match(/^#{2,3}\s+(.+)$/))) { block = { title: m[1].trim(), paras: [], items: [], content: [], groups: [] }; item = null; group = undefined; blocks.push(block); continue; }
    if (!block || !line.trim()) continue;
    if ((m = line.match(/^\*\*(.+)\*\*$/))) { group = block.groups.push(m[1]) - 1; item = null; continue; }
    if ((m = line.match(/^(?:-|\d+\.)\s+(.+)$/))) { item = { text: m[1], more: [], group }; block.items.push(item); block.content.push({ li: m[1] }); continue; }
    if (item && /^\s{2,}\S/.test(line)) { const sub = line.trim().match(/^[-*]\s+(.+)$/); item.more.push(sub ? { li: sub[1] } : { p: line.trim() }); continue; }
    item = null;
    block.paras.push(line.trim());
    block.content.push({ p: line.trim() });
  }
  return { meta, blocks, colophon };
}

function typographic(s) {
  return s.replace(/(\w)'(\w)/g, '$1’$2').replace(/(^|[\s(])'/g, '$1‘').replace(/'/g, '’')
    .replace(/(^|[\s(])"/g, '$1“').replace(/"/g, '”');
}
function inline(s) { return esc(s).replace(/(^|[\s(“])\*([^*\s][^*]*)\*/g, '$1<span class="term">$2</span>'); }
function norm(s) { return String(s).toLowerCase().replace(/[’']/g, "'").trim(); }
function round(n) { return Math.round(n * 10) / 10; }
function fmtPct(n) { return (Number.isInteger(n) ? n : n.toFixed(1)) + '%'; }
