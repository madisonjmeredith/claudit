import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { AUDITS, OWNERS } from '../shared/report/audits.mjs';

const ROOT = join(import.meta.dirname, '..');
const DRAFTS = join(import.meta.dirname, 'fixtures/reports');
const draft = name => readFileSync(join(DRAFTS, `${name}.md`), 'utf8');

function build(markdown, ...flags) {
  const dir = mkdtempSync(join(tmpdir(), 'claudit-'));
  writeFileSync(join(dir, 'draft.md'), markdown);
  const r = spawnSync('node', [join(ROOT, 'shared/report/build-report.mjs'), join(dir, 'draft.md'), join(dir, 'out'), ...flags], { encoding: 'utf8' });
  return { ...r, html: r.status === 0 ? readFileSync(join(dir, 'out/index.html'), 'utf8') : '' };
}

const bodyOf = html => html.slice(html.indexOf('</style>'));
const count = (html, re) => (html.match(re) || []).length;

for (const file of readdirSync(DRAFTS)) {
  test(`${file} builds a complete page`, () => {
    const { status, stderr, html } = build(readFileSync(join(DRAFTS, file), 'utf8'));
    assert.equal(status, 0, stderr);
    assert.match(html, /^<!DOCTYPE html>/);
    for (const [, href] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(html.includes(`id="${href}"`), `#${href} has no target`);
    assert.doesNotMatch(html, /NaN|undefined/);
  });
}

test('every class in the pages has a rule, and every rule is used somewhere', () => {
  const css = readFileSync(join(ROOT, 'shared/report/styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const defined = new Set([...css.matchAll(/\.([a-z][\w-]*)/g)].map(m => m[1]));
  const pages = readdirSync(DRAFTS).map(f => bodyOf(build(readFileSync(join(DRAFTS, f), 'utf8')).html));
  const used = new Set(pages.flatMap(p => [...p.matchAll(/class="([^"]+)"/g)].flatMap(m => m[1].split(/\s+/))));
  const sharePage = readdirSync(join(ROOT, 'skills')).includes('browser-audit') ? readFileSync(join(ROOT, 'skills/browser-audit/scripts/lib/share.mjs'), 'utf8') : '';
  assert.deepEqual([...used].filter(c => !defined.has(c)), []);
  const CLIENT_LOGO = ['client-logo'];
  if (sharePage) assert.deepEqual([...defined].filter(c => !used.has(c) && !CLIENT_LOGO.includes(c) && !sharePage.includes(c)), []);
});

test('every audit has a sample draft, and report.md names every owner', () => {
  const drafted = readdirSync(DRAFTS).map(f => readFileSync(join(DRAFTS, f), 'utf8').match(/^audit: (.*)$/m)[1]);
  assert.deepEqual(drafted.sort(), Object.keys(AUDITS).sort());
  const contract = readFileSync(join(ROOT, 'shared/report.md'), 'utf8');
  for (const o of OWNERS) assert.ok(contract.includes(`| \`${o}\` |`), `${o} isn't in report.md's table`);
});

test('a lead keeps its abbreviations', () => {
  const { html } = build(draft('analytics'));
  assert.match(html, /<p class="lead">Stop counting subscription renewals as website sales\. <span class="owner">Tag Manager<\/span><\/p>\s*<p>U\.S\. renewals/);
});

test('an abbreviation in the lead itself doesn’t end it', () => {
  const { html, stderr } = build(draft('seo').replace('Give the blog a main heading. (theme)', 'Give the U.S. blog a main heading. (theme)'));
  assert.match(html, /<p class="lead">Give the U\.S\. blog a main heading\./, stderr);
});

test('the page counts fixed findings', () => {
  assert.match(build(draft('accessibility')).html, /1 of 3 fixed/);
});

test('gauges rate on fixed thresholds', () => {
  const { html } = build(draft('performance'));
  assert.equal(count(html, /gauge-val--poor">4\.31\ss/g), 1);
  assert.equal(count(html, /gauge-val--good">168\sms/g), 1);
  assert.equal(count(html, /gauge-val--ni">0\.18/g), 1);
  assert.match(html, /What visitors experience <span class="badge badge--first">/);
});

test('lab-only numbers get no pass or fail', () => {
  const { html } = build(draft('performance').replace(/^field: .*$/m, 'field: none, too few visits'));
  assert.match(html, /What visitors experience <\/h2>/);
  assert.match(html, /lab test · lab 1850\sms/);
});

test('--fragment leaves out the page skeleton', () => {
  assert.match(build(draft('seo'), '--fragment').html, /^<title>/);
});

const refusals = [
  ['an unknown owner', 'seo', ['(store admin)', '(the intern)'], /has no owner/],
  ['an unknown kind', 'seo', ['[missing]', '[lost]'], /doesn't start with one of/],
  ['a section it doesn’t know', 'seo', ['### Fix next', '### Fix later'], /isn't a section of this report/],
  ['a card label that would wrap', 'seo', ['Broken-page visits', 'Visits to broken pages'], /over 18 characters/],
  ['a card that links nowhere', 'seo', ['| fix-2 |', '| fix-9 |'], /links to "fix-9"/],
  ['a bar with no threshold', 'seo', [' (healthy at 100%)', ''], /isn't "Label: value% \(healthy at N%\)"/],
  ['a ratio the colors disprove', 'accessibility', ['2.08:1', '3.10:1'], /is 2\.\d\d:1/],
  ['a finding with no criterion', 'accessibility', ['(2.5.8) ', ''], /has no success criterion/],
  ['a missing audit name', 'seo', ['audit: seo-audit', 'audit: seo'], /"audit" is "seo"/],
];
for (const [what, name, [from, to], message] of refusals) {
  test(`refuses ${what}`, () => {
    const { status, stderr } = build(draft(name).replace(from, to));
    assert.equal(status, 1);
    assert.match(stderr, message);
  });
}
