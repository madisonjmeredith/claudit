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
