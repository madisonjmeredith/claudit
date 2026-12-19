import { mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import {
  CHECKED, DECISIONS, FIX_FIRST, FIX_NEXT, decisionsCard, decisionsSection, esc, findLogo, findingsList, inline, page, plainList, section, typographic, writePage,
} from '../../../../shared/report/page.mjs';
import { fmt, plural } from '../../../../shared/scripts/lib.mjs';
import { sharp } from './deps.mjs';
import { isCloud } from './devices.mjs';
import { readFindings } from './report.mjs';
import { browserOf, deviceOf, loadResults, shortLabel, shotCount, widthOf } from './results.mjs';

const text = (s) => inline(typographic(String(s ?? '')));
const longDate = (iso) => new Date(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

const VIEWER = `<dialog class="viewer" id="viewer" aria-label="Screenshot">
  <div class="viewer-bar">
    <span id="viewer-caption"></span>
    <button class="viewer-close" id="viewer-close" type="button">Close</button>
  </div>
  <img class="viewer-image" id="viewer-image" alt="">
</dialog>
<script>
(() => {
  const viewer = document.getElementById('viewer');
  const image = document.getElementById('viewer-image');
  for (const button of document.querySelectorAll('.shot-button')) {
    button.addEventListener('click', () => {
      const source = button.querySelector('img');
      image.src = source.src;
      image.alt = source.alt;
      document.getElementById('viewer-caption').textContent = button.parentElement.querySelector('.shot-caption').textContent;
      viewer.showModal();
    });
  }
  document.getElementById('viewer-close').addEventListener('click', () => viewer.close());
  viewer.addEventListener('click', (event) => { if (event.target === viewer) viewer.close(); });
})();
</script>
`;

async function evidenceImage(runDir, outDir, { tile, crop }) {
  const file = `img/${tile.replace(/[^a-z0-9-]+/gi, '-')}${crop ? `-crop-${crop.join('-')}` : ''}.jpg`;
  let img = sharp(path.join(runDir, `${tile}.jpg`));
  let { width: w, height: h } = await img.metadata();
  if (crop) {
    const [left, top, width, height] = crop;
    img = img.extract({ left, top, width, height });
    [w, h] = [width, height];
  }
  const ratio = h / w;
  const [kind, width] = ratio >= 1.6 ? ['shot--phone', 520] : ratio >= 1.1 ? ['shot--tablet', 820] : w / h >= 2.2 ? ['shot--strip', 1100] : ['shot--wide', 1200];
  await img.resize({ width, withoutEnlargement: true }).jpeg({ quality: 82 }).toFile(path.join(outDir, file));
  return { file, kind };
}

const lead = ({ fix, owner }) => `          <p class="lead">${text(fix)} <span class="owner">${esc(owner)}</span></p>`;
const paragraphs = (detail) => [].concat(detail || []).map((d) => `          <p>${text(d)}</p>`).join('\n');
const entry = (leadHtml, detail) => `        <li>\n${leadHtml}\n${paragraphs(detail)}\n        </li>`;
const listed = (title, items) => (items.length ? `      <h3>${title}</h3>\n${plainList(items.map((i) => typographic(i)))}` : '');

export async function writeSharePage(runDir, config, { fragment = false } = {}) {
  const findings = await readFindings(runDir);
  if (!findings) throw new Error(`Write ${path.join(runDir, 'findings.json')} first; see references/findings.md`);
  const all = await loadResults(runDir);
  const results = all.some((r) => r.group !== 'debug') ? all.filter((r) => r.group !== 'debug') : all;
  const byId = Object.fromEntries(results.map((r) => [r.id, r]));
  const named = (targets) => targets.map((t) => (byId[t] ? shortLabel(byId[t]) : t)).join(', ');

  const outDir = path.join(runDir, 'share');
  await rm(path.join(outDir, 'img'), { recursive: true, force: true });
  await mkdir(path.join(outDir, 'img'), { recursive: true });
  const files = new Set();

  const rank = ['blocker', 'should-fix', 'low'];
  const ordered = [...findings.findings].sort((a, b) => rank.indexOf(a.severity) - rank.indexOf(b.severity));
  const entries = await Promise.all(ordered.map(async (f, i) => {
    const figures = await Promise.all((f.evidence || []).map(async (e) => {
      const { file, kind } = await evidenceImage(runDir, outDir, e);
      files.add(file);
      const device = e.device || named([e.tile.split('/')[0]]);
      return `            <figure class="shot ${kind}">
              <button class="shot-button" type="button"><img class="shot-image" src="${esc(file)}" alt="${esc(e.alt || e.caption || f.title)}" loading="lazy"></button>
              <figcaption class="shot-caption"><strong>${esc(device)}.</strong> ${text(e.caption)}</figcaption>
            </figure>`;
    }));
    return {
      severity: f.severity,
      html: `        <li id="fix-${i + 1}">
          <p class="kind">${i + 1} · ${esc(f.seenOn || named(f.targets))}</p>
${lead(f)}
${paragraphs(f.detail || f.title)}
${f.cause ? `          <p class="cause">${text(f.cause)}</p>` : ''}
${figures.length ? `          <div class="evidence">\n${figures.join('\n')}\n          </div>` : ''}
        </li>`.replace(/\n{2,}/g, '\n'),
    };
  }));
  const first = entries.filter((e) => e.severity === 'blocker');
  const next = entries.filter((e) => e.severity !== 'blocker');
  const { alsoSeen, decisions } = findings;

  const shots = results.reduce((n, r) => n + shotCount(r), 0);
  const pageIds = [...new Set(results.flatMap((r) => r.steps.map((s) => s.id)))];
  const labels = Object.fromEntries(config.pages.map((p) => [p.id, p.label || p.id]));
  const affected = new Set(findings.findings.flatMap((f) => f.targets));
  const clean = results.filter((r) => !affected.has(r.id) && !r.fatal).length;
  const build = results.flatMap((r) => r.steps).find((s) => s.probe?.build)?.probe.build;
  const browsers = plural(results.length, 'browser');
  const started = results.map((r) => r.startedAt).sort()[0];

  const coverage = results.map((r) => `            <tr><td>${esc(deviceOf(r))}</td><td>${esc(browserOf(r))}</td><td>${widthOf(r) ? `${widthOf(r)}px` : ''}</td><td>${r.steps.length}</td><td>${shotCount(r)}</td></tr>`).join('\n');
  const checked = `      <p>A script scrolled each page in each browser and took a screenshot of every screenful. We laid the same screenshot from every browser side by side, read them all, and checked each finding against the full-size picture.</p>
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>Device</th><th>Browser</th><th>Width</th><th>Pages</th><th>Screenshots</th></tr></thead>
          <tbody>
${coverage}
          </tbody>
        </table>
      </div>
      <p>The pages and states: ${esc(pageIds.map((id) => labels[id] || id).join('; '))}.</p>
${findings.notes.map((n) => `      <p>${text(n)}</p>`).join('\n')}
${listed('Checked and found fine', findings.matched)}
${listed('Not ours to fix', findings.notOurs)}`;

  const fixes = (spec, items, note = '') => items.length
    && [spec, section({ ...spec, count: plural(items.length, 'fix', 'fixes') }, note + findingsList(items))];
  const sections = [
    fixes(FIX_FIRST, first.map((e) => e.html)),
    fixes(FIX_NEXT, next.map((e) => e.html)),
    fixes({ id: 'also-seen', title: 'Also seen in every browser' }, alsoSeen.map((a) => entry(lead(a), a.detail)),
      '      <p class="figure-note">These look the same everywhere, so they aren’t differences between browsers.</p>\n'),
    decisions.length && [DECISIONS, decisionsSection(decisions.map((d) => entry(`          <p class="lead">${text(d.question)}</p>`, d.detail)))],
    [CHECKED, section(CHECKED, checked)],
  ].filter(Boolean);
  const toc = sections.map(([{ id, title: name }]) => [id, name]);

  const title = `${config.name} Browser Audit`;
  const logo = findLogo(outDir);
  const html = page({
    client: config.name,
    title,
    accent: 'Browser',
    eyebrow: 'Real browsers and devices · Side by side',
    dek: findings.dek || `the same pages in ${browsers}, side by side.`,
    facts: [
      ['Reviewed', longDate(started)],
      ...(build ? [['Theme', `${build.name}${build.role === 'main' ? ', the live theme' : build.role ? `, ${build.role}` : ''}`]] : []),
      ['Coverage', `${browsers}, ${pageIds.length} pages and states`],
    ],
    cards: [
      { href: toc[0][0], tone: first.length ? 'first' : clean < results.length ? 'next' : 'ok', label: 'Browsers clean', value: `${clean} of ${results.length}`, note: 'Browsers and devices where nothing needs fixing', link: entries.length ? 'View the fixes' : 'View section' },
      { href: 'checked', tone: 'ok', label: 'Screens compared', value: fmt(shots), note: `Screenshots of ${pageIds.length} pages and states`, link: 'View section' },
      ...(decisions.length ? [decisionsCard(decisions.length, config.name)] : []),
    ],
    toc,
    body: sections.map(([, html]) => html),
    colophon: [
      `Run ${longDate(started)}.${results.some((r) => isCloud(r.target)) ? ' The phones, tablets, and Windows browsers were real ones, reached through BrowserStack.' : ''}`,
    ],
    logo,
    fragment,
    after: files.size ? VIEWER : '',
  });
  writePage(outDir, html, { icon: 'devices', title, logo, files: [...files] });
}
