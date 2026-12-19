import { existsSync } from 'node:fs';
import { appendFile, mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { ledgerFile } from './paths.mjs';

export async function api(endpoint, creds) {
  const res = await fetch(`https://api.browserstack.com/automate/${endpoint}`, {
    headers: { Authorization: 'Basic ' + Buffer.from(`${creds.user}:${creds.key}`).toString('base64') },
  });
  if (!res.ok) throw new Error(`BrowserStack API ${endpoint}: ${res.status} ${res.statusText}`);
  return res.json();
}

export async function browsersAndPlan(creds) {
  const [browsers, plan] = await Promise.all([api('browsers.json', creds), api('plan.json', creds)]);
  return { browsers, plan, summary: `${plan.automate_plan} plan, ${plan.parallel_sessions_max_allowed} parallel sessions, ${plan.parallel_sessions_running} running` };
}

export async function session(id, creds) {
  return (await api(`sessions/${id}.json`, creds)).automation_session;
}

export async function readLedger() {
  if (!existsSync(ledgerFile())) return [];
  return (await readFile(ledgerFile(), 'utf8')).split('\n').filter(Boolean).map((line) => JSON.parse(line));
}

export async function recordUsage(entries) {
  const known = new Set((await readLedger()).map((e) => e.session));
  const fresh = entries.filter((e) => !known.has(e.session));
  if (!fresh.length) return 0;
  await mkdir(path.dirname(ledgerFile()), { recursive: true });
  await appendFile(ledgerFile(), fresh.map((e) => JSON.stringify(e)).join('\n') + '\n');
  return fresh.length;
}
