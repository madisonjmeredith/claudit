import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

export const CREDENTIALS_FILE = process.env.BROWSERSTACK_CREDENTIALS
  || path.join(os.homedir(), '.config', 'browserstack', 'credentials.env');

export function auditsFolder() {
  if (!process.env.CLAUDIT_AUDITS) throw new Error('Say where audits are kept: bs --audits <folder> <command> ...');
  return path.resolve(process.env.CLAUDIT_AUDITS.replace(/^~(?=\/|$)/, os.homedir()));
}

export const ledgerFile = () => path.join(auditsFolder(), 'browserstack-usage.jsonl');
export const clientDir = (client) => path.join(auditsFolder(), client);
export const settingsDir = (client) => path.join(clientDir(client), 'browser');
export const configFile = (client) => path.join(settingsDir(client), 'config.json');

export function runDir(client, run) {
  if (run.includes('/')) return path.resolve(run);
  const dated = run.match(/^(\d{4}-\d{2}-\d{2})(-.+)?$/);
  return dated
    ? path.join(clientDir(client), `${dated[1]}-browser${dated[2] || ''}`)
    : path.join(settingsDir(client), 'runs', run);
}

export function loadCredentials() {
  if (!process.env.BROWSERSTACK_USERNAME && existsSync(CREDENTIALS_FILE)) process.loadEnvFile(CREDENTIALS_FILE);
  return { user: process.env.BROWSERSTACK_USERNAME, key: process.env.BROWSERSTACK_ACCESS_KEY };
}

export function requireCredentials() {
  const creds = loadCredentials();
  if (!creds.user || !creds.key) {
    throw new Error(
      `No BrowserStack credentials. Set BROWSERSTACK_USERNAME and BROWSERSTACK_ACCESS_KEY, or put them in ${CREDENTIALS_FILE}.\n`
      + 'Both are on BrowserStack under Account > Settings > Automate.',
    );
  }
  return creds;
}

export async function readJson(file, fallback) {
  return existsSync(file) ? JSON.parse(await readFile(file, 'utf8')) : fallback;
}
