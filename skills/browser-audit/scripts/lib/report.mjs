import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { OWNERS } from '../../../../shared/report/audits.mjs';
import { esc, inline } from '../../../../shared/report/page.mjs';
import { readJson } from './paths.mjs';
import { browserOf, deviceOf, loadResults, shotCount } from './results.mjs';

const SEVERITY = { blocker: 'Fix first', 'should-fix': 'Fix next', low: 'Fix next (minor)' };

const code = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>');

export async function readFindings(runDir) {
  const written = await readJson(path.join(runDir, 'findings.json'), null);
  if (!written) return null;
  const data = { findings: [], alsoSeen: [], decisions: [], matched: [], notOurs: [], notes: [], ...written };
  const problems = [];
  for (const [i, f] of data.findings.entries()) {
    if (!SEVERITY[f.severity]) problems.push(`finding ${i + 1}: severity must be blocker, should-fix, or low`);
    if (!f.title) problems.push(`finding ${i + 1}: missing "title" (the problem, in a line)`);
    if (!f.fix) problems.push(`finding ${i + 1}: missing "fix" (what to do about it, in the imperative)`);
    if (!OWNERS.includes(f.owner)) problems.push(`finding ${i + 1}: "owner" must be one of ${OWNERS.join(', ')}`);
    if (!Array.isArray(f.targets) || !f.targets.length) problems.push(`finding ${i + 1}: "targets" must list the device IDs it was seen on`);
    for (const e of f.evidence || []) {
      if (!existsSync(path.join(runDir, `${e.tile}.jpg`))) problems.push(`finding ${i + 1}: no screenshot ${e.tile}.jpg`);
    }
  }
  for (const a of data.alsoSeen) if (!a.fix || !OWNERS.includes(a.owner)) problems.push(`alsoSeen "${a.fix || a.title || ''}": needs a "fix" and an "owner"`);
  for (const d of data.decisions) if (!/\?$/.test(d.question || '')) problems.push(`decision "${d.question || ''}": phrase it as a question`);
  if (problems.length) throw new Error(`findings.json:\n  - ${problems.join('\n  - ')}`);
  return data;
}

function qaSheetRows(results, findings) {
  return results.filter((r) => r.group !== 'debug').map((r) => {
    const mine = findings.findings.filter((f) => f.targets.includes(r.id));
    const failing = mine.filter((f) => f.severity !== 'low');
    return {
      device: deviceOf(r),
      browser: browserOf(r),
      result: r.fatal ? 'skip' : failing.length ? 'fail' : 'pass',
      issue: r.fatal ? `Session ended early: ${r.fatal}` : mine.map((f) => f.title).join('; '),
    };
  });
}

export async function writeReport(runDir) {
  const results = await loadResults(runDir);
  const sheets = await readJson(path.join(runDir, 'sheets.json'), []);
  const flags = await readJson(path.join(runDir, 'probe-diff.json'), []);
  const findings = await readFindings(runDir);
  const name = path.basename(runDir);

  const sessions = results.map((r) => `
      <tr>
        <td>${esc(r.label)}</td>
        <td>${esc(browserOf(r))}</td>
        <td>${esc(r.target?.tier || '')}</td>
        <td>${r.steps.length} steps, ${shotCount(r)} shots${r.fatal ? ` · <strong>ended early:</strong> ${esc(r.fatal)}` : ''}</td>
        <td>${r.browserstack ? `${Math.round(r.browserstack.duration / 6) / 10} min` : 'local'}</td>
        <td>${r.browserstack?.publicUrl ? `<a href="${esc(r.browserstack.publicUrl)}">Session video</a>` : ''}</td>
      </tr>`).join('');

  const findingItems = (findings?.findings || []).map((f) => `
      <li class="finding finding--${esc(f.severity)}">
        <h3>${esc(f.title)}</h3>
        <p class="meta">${esc(SEVERITY[f.severity])} · ${esc(f.where || f.targets.join(', '))} · ${esc(f.owner)}</p>
        <p><strong>${esc(f.fix)}</strong></p>
        ${[].concat(f.detail || []).map((d) => `<p>${inline(d)}</p>`).join('')}
        ${f.cause ? `<p class="meta"><strong>Cause:</strong> ${inline(f.cause)}</p>` : ''}
        ${f.technical ? `<p class="meta"><strong>In the code:</strong> ${code(f.technical)}</p>` : ''}
        ${(f.evidence || []).map((e) => `<a href="${esc(e.tile)}.jpg"><img class="tile" src="${esc(e.tile)}.jpg" alt="${esc(e.caption || e.tile)}" loading="lazy"></a>`).join('')}
      </li>`).join('');

  const gallery = [...new Set(sheets.map((s) => s.group))].map((g) => `
    <h2>${esc(g[0].toUpperCase() + g.slice(1))}</h2>
    ${sheets.filter((s) => s.group === g).map((s) => `
    <figure>
      <figcaption>${esc(s.shots.join(', '))}</figcaption>
      <a href="${esc(s.file)}"><img class="sheet" src="${esc(s.file)}" alt="${esc(s.shots.join(', '))}" loading="lazy"></a>
    </figure>`).join('')}`).join('');

  const flagRows = flags.map((f) => `
      <tr><td>${esc(f.target)}</td><td>${esc(f.step)}</td><td>${esc(f.kind)}</td><td>${esc(f.detail)}</td></tr>`).join('');

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Cross-browser run ${esc(name)}</title>
<style>
body {
  color: #1a1a1a;
  font-family: -apple-system, "Helvetica Neue", Arial, sans-serif;
  line-height: 1.5;
  margin-left: auto;
  margin-right: auto;
  max-width: 1560px;
  padding: 24px;
}

h1,
h2 {
  color: #1b2a38;
}

table {
  border-collapse: collapse;
  margin-bottom: 32px;
  width: 100%;
}

td,
th {
  border-bottom: 1px solid #ddd;
  font-size: 14px;
  padding: 6px 10px;
  text-align: left;
  vertical-align: top;
}

figure {
  margin-bottom: 32px;
  margin-left: 0;
  margin-right: 0;
}

figcaption {
  font-size: 14px;
  font-weight: 600;
  margin-bottom: 6px;
}

.finding {
  border-left: 4px solid #999;
  margin-bottom: 24px;
  padding-left: 16px;
}

.finding--blocker {
  border-left-color: #c8102e;
}

.finding--should-fix {
  border-left-color: #e8a838;
}

.findings {
  list-style: none;
  padding-left: 0;
}

.meta {
  color: #555;
  font-size: 14px;
}

.sheet {
  border: 1px solid #ccc;
  max-width: 100%;
}

.tile {
  border: 1px solid #ccc;
  margin-right: 8px;
  max-width: 420px;
}
</style>
</head>
<body>
  <h1>Cross-browser run ${esc(name)}</h1>
  <p>${esc(results[0]?.site || '')}${results[0]?.theme ? `, theme ${esc(results[0].theme)}` : ''}. Session video links carry BrowserStack access tokens, so this page stays local.</p>
  <h2>Sessions</h2>
  <table>
    <thead><tr><th>Device</th><th>Browser</th><th>Tier</th><th>Captured</th><th>Billed</th><th></th></tr></thead>
    <tbody>${sessions}
    </tbody>
  </table>
  <h2>Findings</h2>
  ${findings ? `<ul class="findings">${findingItems}\n  </ul>` : '<p>Not reviewed yet.</p>'}
  <h2>Layout probe flags</h2>
  ${flags.length ? `<table>
    <thead><tr><th>Device</th><th>Page</th><th>Check</th><th>Detail</th></tr></thead>
    <tbody>${flagRows}
    </tbody>
  </table>` : '<p>None.</p>'}
  ${gallery}
</body>
</html>
`;
  await writeFile(path.join(runDir, 'report.html'), html);
  if (findings) await writeFile(path.join(runDir, 'qa-sheet-browsers.json'), JSON.stringify(qaSheetRows(results, findings), null, 1));
  return { file: path.join(runDir, 'report.html'), findings };
}
