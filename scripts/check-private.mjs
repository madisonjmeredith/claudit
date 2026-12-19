#!/usr/bin/env node
// Looks for client data and personal details before they reach this public repo.
//
//   node scripts/check-private.mjs             the working tree
//   node scripts/check-private.mjs --history   every commit too, messages included
//
// Client names come from ~/.config/claudit/private-names.txt, one per line; never list them here.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const NAMES_FILE = join(homedir(), '.config/claudit/private-names.txt');
const PATTERNS = {
  'home folder': /\/Users\/(?!<|you\b)[\w.-]+/g,
  'email address': /[\w.+-]+@(?!example\.(?:test|com)\b|cadence-labs\.com\b)[\w-]+\.[a-z]{2,}\b/gi,
  'ticket key': /\b(?!ABC-|WCAG-|GTM-|UTF-|ISO-|SHA-|RFC-|GT-|AW-|DC-|UA-|HTTP-|EN-|US-|CA-|L?GPL-)[A-Z]{2,10}-\d+\b/g,
  'Google file': /docs\.google\.com\/\w+\/d\/[\w-]{10,}/g,
  'store handle': /(?<![\w-])(?!example)[a-z0-9-]+\.myshopify\.com/g,
  'analytics ID': /\b(?:G|GTM)-(?!EXAMPLE|XXXX)(?=[A-Z0-9]*\d)[A-Z0-9]{6,12}\b/g,
  'key or token': /\b(?:AIza[\w-]{30,}|gh[pousr]_\w{30,}|sk-[\w-]{20,}|GOCSPX-[\w-]{20,})/g,
};
const ALLOWED = [/^https:\/\/github\.com\/madisonjmeredith/, /"name": "Madison Meredith"/, /^Co-Authored-By: /, /Copyright \(c\) \d{4} Madison Meredith/];

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 28 });
const names = existsSync(NAMES_FILE) ? readFileSync(NAMES_FILE, 'utf8').split('\n').map(s => s.trim()).filter(s => s && !s.startsWith('#')) : null;
if (!names) console.error(`no ${NAMES_FILE}, so client names aren't being checked`);
else PATTERNS['private name'] = new RegExp(`(?<![a-z0-9])(?:${names.map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![a-z0-9])`, 'gi');

const hits = new Map();
function scan(where, text) {
  text.split('\n').forEach((line, i) => {
    if (ALLOWED.some(re => re.test(line.trim()))) return;
    for (const [what, re] of Object.entries(PATTERNS)) {
      for (const m of line.matchAll(re)) {
        const key = `${what}: ${m[0]}`;
        if (!hits.has(key)) hits.set(key, []);
        hits.get(key).push(`${where}:${i + 1}`);
      }
    }
  });
}
const isText = buf => !buf.subarray(0, 8000).includes(0);

for (const f of git('ls-files', '-co', '--exclude-standard').split('\n').filter(Boolean)) {
  if (!existsSync(f)) continue;
  const buf = readFileSync(f);
  scan(f, f);
  if (isText(buf)) scan(f, buf.toString());
}

if (process.argv.includes('--history')) {
  for (const commit of git('log', '--all', '-m', '-p', '--unified=0', '--no-color', '--format=%x00%h%x00%B%x00').split(/\0(?=[0-9a-f]+\0)/)) {
    const [hash, message, diff] = commit.replace(/^\0/, '').split('\0');
    scan(`${hash} message`, message || '');
    scan(`${hash} diff`, (diff || '').split('\n').filter(l => /^[+-](?![+-])/.test(l)).join('\n'));
  }
}

for (const [k, where] of hits) console.log(`${k}\n  ${[...new Set(where)].slice(0, 5).join('\n  ')}${where.length > 5 ? `\n  and ${where.length - 5} more` : ''}`);
console.log(hits.size ? `\n${hits.size} to look at` : 'clean');
process.exit(hits.size || !names ? 1 : 0);
