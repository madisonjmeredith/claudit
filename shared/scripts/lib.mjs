import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const USER_AGENT = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/154.0.0.0 Safari/537.36';
const sleep = ms => new Promise(r => setTimeout(r, ms));

// A 4xx or 5xx is data; only a failed request, a lasting 429, or a response `valid` rejects is an error.
export function createFetcher({ fixtures, save, rate = 2, retries = 2, backoff = 5000 }) {
  if (save) mkdirSync(save, { recursive: true });
  const errors = [];
  let last = 0;
  async function get(url, { valid = () => true, name } = {}) {
    const file = (name || 'u_' + createHash('sha1').update(url).digest('hex').slice(0, 16)) + '.json';
    let r;
    if (fixtures) {
      r = existsSync(join(fixtures, file)) ? JSON.parse(readFileSync(join(fixtures, file), 'utf8')) : { error: `fixture for ${url} missing` };
    } else {
      for (let attempt = 0; attempt <= retries; attempt++) {
        if (attempt) await sleep(backoff * attempt);
        const wait = last + 1000 / rate - Date.now();
        if (wait > 0) await sleep(wait);
        last = Date.now();
        try {
          const res = await fetch(url, { redirect: 'manual', headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' }, signal: AbortSignal.timeout(30000) });
          r = { url, status: res.status, location: res.headers.get('location'), contentType: res.headers.get('content-type'), xRobots: res.headers.get('x-robots-tag'), text: await res.text() };
          if (res.status === 429) r.error = '429 rate limited (not a fact about the page)';
          else if (res.status >= 500 || !valid(r)) r.retry = true;
          if (!r.error && !r.retry) break;
        } catch (e) {
          r = { url, error: 'request failed: ' + e.message };
        }
      }
      if (r.retry && !valid(r)) r.error = `${r.status}: not a usable response after ${retries + 1} tries`;
      delete r.retry;
      if (save) writeFileSync(join(save, file), JSON.stringify(r));
    }
    if (r.error) errors.push(`${url}: ${r.error}`);
    return r;
  }
  return { get, errors };
}

export function parseArgs(argv, defaults = {}, switches = []) {
  const a = { ...defaults, _: [] };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (!k.startsWith('--')) a._.push(k);
    else if (!switches.includes(k.slice(2)) && i + 1 < argv.length && !argv[i + 1].startsWith('--')) a[k.slice(2)] = argv[++i];
    else a[k.slice(2)] = true;
  }
  return a;
}

export function createClient({ fixtures, save, auth = true }) {
  const token = fixtures || !auth ? null : accessToken();
  if (save) mkdirSync(save, { recursive: true });
  const errors = [];

  async function call(name, url, body, { raw = false } = {}) {
    let j;
    if (fixtures) {
      const file = join(fixtures, name + (raw ? '.txt' : '.json'));
      if (!existsSync(file)) j = { error: { message: `fixture ${name} missing` } };
      else j = raw ? { text: readFileSync(file, 'utf8') } : JSON.parse(readFileSync(file, 'utf8'));
    } else {
      try {
        const r = await fetch(url, {
          method: body ? 'POST' : 'GET',
          headers: raw ? {} : { Authorization: 'Bearer ' + token, ...(body && { 'Content-Type': 'application/json' }) },
          body: body && JSON.stringify(body),
        });
        const text = await r.text();
        if (raw) j = r.ok ? { text } : { error: { code: r.status, message: text.slice(0, 200) } };
        else {
          try { j = JSON.parse(text); } catch { j = { error: { code: r.status, message: 'not JSON: ' + text.slice(0, 120).replace(/\s+/g, ' ') } }; }
          if (!r.ok && !j.error) j = { error: { code: r.status, message: text.slice(0, 200) } };
        }
      } catch (e) {
        j = { error: { message: 'request failed: ' + e.message } };
      }
      if (save) writeFileSync(join(save, name + (raw && !j.error ? '.txt' : '.json')), raw && !j.error ? j.text : JSON.stringify(j, null, 1));
    }
    if (!j.error) return { data: raw ? j.text : j };
    const error = describeError(j.error);
    errors.push(`${name}: ${error}`);
    return { error };
  }

  return { call, errors };
}

export function describeError(e) {
  const msg = `${e.code || ''} ${e.status || ''} ${e.message || ''}`.replace(/\s+/g, ' ').trim();
  if (/insufficient authentication scopes/i.test(msg)) return msg + ' (this login lacks the scope; read-only access cannot see it)';
  if (/has not been used in project|is disabled|SERVICE_DISABLED/i.test(msg)) return msg + " (enable the API in the OAuth client's project; it takes a few minutes)";
  if (/UNAUTHENTICATED|invalid authentication credentials/i.test(msg)) return msg + ' (the login expired; rerun gcloud auth application-default login with --client-id-file)';
  if (/PERMISSION_DENIED|does not have sufficient permissions|not have permission/i.test(msg)) return msg + ' (this login cannot read it; ask for access)';
  if (/RESOURCE_EXHAUSTED|quota/i.test(msg)) return msg + ' (quota, not a fact about the property)';
  return msg;
}

export function accessToken() {
  try {
    return execSync('gcloud auth application-default print-access-token', { stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
  } catch (e) {
    console.error('Could not get an access token from Application Default Credentials. Log in with:');
    console.error('  gcloud auth application-default login --client-id-file=<client json> --scopes=https://www.googleapis.com/auth/cloud-platform,https://www.googleapis.com/auth/analytics.readonly,https://www.googleapis.com/auth/tagmanager.readonly');
    console.error(e.stderr?.toString().trim() || e.message);
    process.exit(1);
  }
}

export function createOutput() {
  let checks = 0;
  return {
    section: title => console.log(`\n${title}`),
    line(tag, text) {
      if (tag === 'CHECK') checks++;
      console.log(`  ${tag.padEnd(5)} ${text}`);
    },
    finish(errors) {
      console.log();
      console.log(`${checks} line${checks === 1 ? '' : 's'} marked CHECK. ${errors.length ? `${errors.length} request${errors.length === 1 ? '' : 's'} failed; every ERROR section is unknown, not clean.` : 'No request failed.'}`);
      process.exit(errors.length ? 3 : 0);
    },
  };
}

export const label = s => String(s || '').toLowerCase().replace(/_/g, ' ');
export const fmt = (n, digits = 0) => Number(n).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const share = (n, total) => (total ? `${((n / total) * 100).toFixed(1)}%` : '—');
export const count = items => items.reduce((m, x) => ((m[x] = (m[x] || 0) + 1), m), {});
export const plural = (n, word, many = word + 's') => `${fmt(n)} ${n === 1 ? word : many}`;
