import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { container } from './fixtures/make-gtm.mjs';

const ROOT = join(import.meta.dirname, '..');
const run = (file, ...args) => spawnSync('node', [join(ROOT, file), ...args], { encoding: 'utf8' });
const scriptFolders = readdirSync(join(ROOT, 'skills')).map(s => `skills/${s}/scripts`).filter(f => { try { return readdirSync(join(ROOT, f)); } catch { return false; } });
const scripts = [...scriptFolders, 'shared/scripts'].flatMap(f => readdirSync(join(ROOT, f)).map(n => `${f}/${n}`));

for (const f of ['seo-audit/scripts/crawl.mjs', 'seo-audit/scripts/url-history.mjs', 'analytics-audit/scripts/ga4-property.mjs', 'analytics-audit/scripts/gtm-container.mjs', 'analytics-audit/scripts/order-reconcile.mjs']) {
  test(`${f} explains itself with no arguments`, () => {
    const r = run(`skills/${f}`);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /^usage:/);
  });
}

test('page scripts parse', () => {
  const dir = mkdtempSync(join(tmpdir(), 'claudit-'));
  for (const f of scripts.filter(f => f.endsWith('.js'))) {
    const copy = join(dir, f.replaceAll('/', '-').replace(/\.js$/, '.mjs'));
    writeFileSync(copy, readFileSync(join(ROOT, f)));
    const r = spawnSync('node', ['--check', copy], { encoding: 'utf8' });
    assert.equal(r.status, 0, `${f}: ${r.stderr}`);
  }
});

test('a consent-passing tag isn’t flagged, and a pixel that also loads a script is', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'claudit-')), 'container.json');
  writeFileSync(file, JSON.stringify(container));
  const { stdout, stderr } = run('skills/analytics-audit/scripts/gtm-container.mjs', 'GTM-EXAMPLE', '--export', file);
  assert.match(stdout, /pass the consent choice along.*"UET consent"/, stderr);
  const flagged = stdout.split('\n').find(l => l.includes('non-Google tags with no consent setting'));
  assert.match(flagged, /"Chat widget".*"Pixel base"/);
  assert.doesNotMatch(flagged, /UET consent/);
});

const block = (file, name) => readFileSync(join(ROOT, file), 'utf8').match(new RegExp(`// --- ${name}[\\s\\S]*?// --- end ${name} ---`))?.[0];

test('probes that share a block carry the same one', () => {
  const a11y = 'skills/accessibility-audit/scripts', perf = 'skills/performance-audit/scripts';
  const same = (name, ...files) => {
    const [first, ...rest] = files.map(f => block(f, name));
    assert.ok(first, `${files[0]} has no "${name}" block`);
    rest.forEach((b, i) => assert.equal(b, first, `${files[i + 1]}'s "${name}" block differs from ${files[0]}'s`));
  };
  same('platform tells', `${a11y}/axe-page-probe.js`, `${perf}/vitals-page-probe.js`);
  same('shared helpers', `${a11y}/axe-page-probe.js`, `${a11y}/dialog-check.js`);
  same('shared helpers', `${perf}/vitals-page-probe.js`, `${perf}/inp-recorder.js`);
  const helper = (f, name) => readFileSync(join(ROOT, f), 'utf8').match(new RegExp(`^const ${name} = [\\s\\S]*?;$(?=\\n(?:const|//))`, 'm'))?.[0];
  for (const name of ['sel', 'vis', 'txt']) {
    const first = helper(`${a11y}/axe-page-probe.js`, name);
    assert.ok(first);
    for (const f of [`${a11y}/dialog-check.js`, `${a11y}/focus-recorder.js`, 'shared/scripts/client-logo.js']) assert.equal(helper(f, name), first, `${f}'s ${name}() differs`);
  }
});

test('page scripts end in an expression, since that value is what the call returns', () => {
  for (const f of scripts.filter(f => f.endsWith('.js'))) {
    const last = readFileSync(join(ROOT, f), 'utf8').trim().split('\n').at(-1);
    assert.doesNotMatch(last, /^(const|let|var|function|if|for|return|\}\)?;?$)/, `${f} ends with "${last}"`);
  }
});

test('ga4-property prints the session total GA4 returns, not the sum of the day rows', () => {
  const rows = [1000, 1200, 900, 1100].map((s, i) => ({
    dimensionValues: [{ value: `2026120${i + 1}` }],
    metricValues: [s, 5000, 10, 3, 99.5].map(v => ({ value: String(v) })),
  }));
  const totalsLine = dir => {
    const { stdout, stderr } = run('skills/analytics-audit/scripts/ga4-property.mjs', '123456', '--fixtures', dir);
    const l = stdout.split('\n').find(l => l.includes('sessions ') && l.includes('events '));
    assert.ok(l, stderr || stdout);
    return l;
  };
  const withTotals = mkdtempSync(join(tmpdir(), 'claudit-'));
  writeFileSync(join(withTotals, 'report-daily.json'), JSON.stringify({ rows, rowCount: 4, totals: [{ metricValues: [4250, 20000, 40, 12, 398].map(v => ({ value: String(v) })) }] }));
  assert.match(totalsLine(withTotals), /sessions 4,250, events 20,000/);
  const zero = mkdtempSync(join(tmpdir(), 'claudit-'));
  writeFileSync(join(zero, 'report-daily.json'), JSON.stringify({ rows, rowCount: 4, totals: [{ metricValues: [0, 20000, 40, 12, 398].map(v => ({ value: String(v) })) }] }));
  assert.match(totalsLine(zero), /sessions 0, events 20,000/);
  const without = mkdtempSync(join(tmpdir(), 'claudit-'));
  writeFileSync(join(without, 'report-daily.json'), JSON.stringify({ rows, rowCount: 4 }));
  assert.match(totalsLine(without), /sessions 4,200, events 20,000/);
});
