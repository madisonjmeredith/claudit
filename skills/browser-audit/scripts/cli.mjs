import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { count, parseArgs } from '../../../shared/scripts/lib.mjs';
import { browsersAndPlan, readLedger, recordUsage, session } from './lib/bstack.mjs';
import { loadConfig, siteUrl } from './lib/config.mjs';
import { sharp } from './lib/deps.mjs';
import { TARGETS, isCloud, resolveTargets, targetsById } from './lib/devices.mjs';
import { discover } from './lib/discover.mjs';
import { CREDENTIALS_FILE, auditsFolder, ledgerFile, loadCredentials, readJson, requireCredentials, runDir } from './lib/paths.mjs';
import { PLATFORMS } from './lib/platforms.mjs';
import { writeReport } from './lib/report.mjs';
import { loadResults } from './lib/results.mjs';
import { checkSignIn, closeBrowser, live, runTarget, sleep } from './lib/session.mjs';
import { LABEL_H, buildContactSheets, labelPng } from './lib/sheets.mjs';
import { writeSharePage } from './lib/share.mjs';
import { themesFromToml } from './lib/shopify-admin.mjs';

const HELP = `bs: the same pages in several real browsers, side by side.

  bs --audits <folder> <command> ...

  doctor                                      check Node, packages, credentials, Chrome, and Safari
  init <client> --site ADDRESS [--platform ${Object.keys(PLATFORMS).join('|')}] [--name "Client"] [--ticket KEY] [--force]
                [--theme ID|live] [--repo DIR] [--admin]        (Shopify only)
                                              draft the client's settings from the site
  devices                                     the BrowserStack devices each target resolves to today (free)
  run <client> --targets a,b [--run NAME] [--steps x,y] [--theme ID|live] [--parallel N] [--headless] [--send-auth]
  durations <client> --run NAME               billed minutes per session; adds them to the usage ledger
  usage                                       BrowserStack minutes used so far, from the ledger
  sheets <client> --run NAME                  contact sheets, layout probe flags, and report.html
  report <client> --run NAME                  rebuild report.html and qa-sheet-browsers.json from findings.json
  share <client> --run NAME [--fragment]      build the page to publish, and its images, from findings.json
  compare <client> --run NAME --out FILE target/shot[@x,y,w,h] ...
                                              lay screenshots (or crops) side by side
  video <client> --run NAME <target> [--session N] [--out FILE]
                                              download a session recording

A run named for a date is kept as <client>/<date>-browser; any other name is a trial run in <client>/browser/runs.
Set QA_SITE_AUTH=user:password for a site behind HTTP Basic Auth.

Targets: ${TARGETS.map((t) => t.id).join(', ')}`;

const SWITCHES = ['admin', 'force', 'fragment', 'headless', 'send-auth'];
const { _: [command, ...positional], ...opts } = parseArgs(process.argv.slice(2), {}, SWITCHES);
const list = (v = '') => v.split(',').map((s) => s.trim()).filter(Boolean);
const today = () => new Date().toLocaleDateString('en-CA');

function needClient() {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(positional[0] || '')) throw new Error('Name the client by its folder: lowercase letters, digits, and hyphens.');
  return positional[0];
}

function needRun(client) {
  if (!opts.run) throw new Error('Name the run with --run.');
  return runDir(client, opts.run);
}

async function durations(client, dir) {
  const creds = requireCredentials();
  const results = await loadResults(dir);
  let total = 0;
  const ledger = [];
  for (const r of results) {
    if (!isCloud(r.target) || !r.sessionIds.length) continue;
    const details = await Promise.all(r.sessionIds.map((id) => session(id, creds)));
    const sessions = details.map((s, i) => ({ id: r.sessionIds[i], duration: s.duration || 0, status: s.status, publicUrl: s.public_url }));
    for (const [i, s] of details.entries()) {
      ledger.push({ user: creds.user, session: r.sessionIds[i], client, run: path.basename(dir), target: r.id, seconds: s.duration || 0, at: s.created_at });
    }
    const last = details.at(-1);
    r.browserstack = { device: last.device, os: `${last.os} ${last.os_version}`, browser: `${last.browser} ${last.browser_version || ''}`.trim() };
    r.browserstack.sessions = sessions;
    r.browserstack.duration = sessions.reduce((n, s) => n + s.duration, 0);
    r.browserstack.publicUrl = sessions[0].publicUrl;
    const file = path.join(dir, r.id, 'result.json');
    const saved = await readJson(file, {});
    await writeFile(file, JSON.stringify({ ...saved, browserstack: r.browserstack }, null, 1));
    total += r.browserstack.duration;
    console.log(`${r.id.padEnd(14)} ${String(r.browserstack.duration).padStart(5)}s  ${sessions.map((s) => s.status).join(', ')}`);
  }
  const added = await recordUsage(ledger);
  console.log(`this run: ${(total / 60).toFixed(1)} min billed (${added} new sessions added to the ledger)`);
  await usage(creds.user);
}

async function usage(user) {
  user ||= loadCredentials().user;
  const entries = (await readLedger()).filter((e) => !user || e.user === user);
  const seconds = entries.reduce((n, e) => n + e.seconds, 0);
  const byClient = {};
  for (const e of entries) byClient[e.client] = (byClient[e.client] || 0) + e.seconds;
  console.log(`ledger (${ledgerFile()}): ${(seconds / 60).toFixed(1)} min across ${entries.length} sessions${user ? ` for ${user}` : ''}`);
  for (const [c, n] of Object.entries(byClient)) console.log(`  ${c}: ${(n / 60).toFixed(1)} min`);
}

async function doctor() {
  const ok = (label, good, detail) => console.log(`${good ? 'ok  ' : 'FIX '} ${label}${detail ? `: ${detail}` : ''}`);
  const [major, minor] = process.versions.node.split('.').map(Number);
  ok('Node 20.12 or newer', major > 20 || (major === 20 && minor >= 12), process.versions.node);
  ok('packages installed', true, process.env.CLAUDIT_DEPS);
  const creds = loadCredentials();
  ok('BrowserStack credentials', !!(creds.user && creds.key), creds.user ? `user ${creds.user}` : `set them in ${CREDENTIALS_FILE}`);
  if (creds.user && creds.key) {
    try {
      const { summary } = await browsersAndPlan(creds);
      ok('BrowserStack API', true, summary);
    } catch (err) {
      ok('BrowserStack API', false, err.message);
    }
  }
  const chrome = ['/Applications/Google Chrome.app', path.join(os.homedir(), 'Applications/Google Chrome.app')].some(existsSync)
    || spawnSync('which', ['google-chrome']).status === 0;
  ok('Google Chrome (for init and the dry-run targets)', chrome);
  const safari = process.platform === 'darwin' && existsSync('/usr/bin/safaridriver');
  ok('safaridriver (for mac-safari)', safari, safari ? 'also needs Safari > Settings > Developer > "Allow remote automation"' : 'macOS only');
  ok('audits folder', true, `${auditsFolder()}${existsSync(auditsFolder()) ? '' : ' (made on the first run)'}`);
  await usage(creds.user);
}

async function run(client) {
  const config = { ...await loadConfig(client, opts.theme ? { theme: opts.theme } : {}), auth: process.env.QA_SITE_AUTH };
  const ids = list(opts.targets);
  if (!ids.length) {
    throw new Error(`Pass --targets. The settings list: ${config.targets.join(', ')}`);
  }
  let targets = targetsById(ids);
  if (config.auth && ids.includes('mac-safari')) throw new Error('Safari won\'t open an address with a sign-in in it. Leave out mac-safari, or check a copy of the site that has no sign-in.');
  await checkSignIn(config);
  let creds = {};
  let parallel = 1;
  if (targets.some(isCloud)) {
    if (config.auth && !opts['send-auth']) {
      throw new Error('QA_SITE_AUTH would end up in BrowserStack\'s session logs. Ask first, then pass --send-auth.');
    }
    creds = requireCredentials();
    const { browsers, plan } = await browsersAndPlan(creds);
    targets = resolveTargets(targets, browsers);
    parallel = Math.max(1, Math.min(Number(opts.parallel || 5), plan.parallel_sessions_max_allowed - plan.parallel_sessions_running));
  }
  if (targets.some((t) => t.local === 'safari') && process.platform !== 'darwin') throw new Error('mac-safari only runs on a Mac');
  const name = opts.run || today();
  const dir = runDir(client, name);
  await mkdir(dir, { recursive: true });
  const onlySteps = list(opts.steps);
  console.log(`run "${name}" in ${dir}\n  ${targets.map((t) => `${t.id} (${t.label})`).join('\n  ')}`);

  const shared = { config, runName: name, dir, creds, onlySteps, headless: !!opts.headless };
  const drain = async (queue) => {
    while (queue.length) await runTarget(queue.shift(), shared);
  };
  const localQueue = targets.filter((t) => !isCloud(t));
  const cloudQueue = targets.filter(isCloud);
  await Promise.all([drain(localQueue), ...Array.from({ length: cloudQueue.length ? parallel : 0 }, () => drain(cloudQueue))]);
  if (targets.some(isCloud)) {
    await sleep(8000);
    await durations(client, dir);
  }
}

async function compare(client) {
  const dir = needRun(client);
  const items = positional.slice(1);
  if (!items.length || !opts.out) {
    throw new Error('Usage: bs compare <client> --run NAME --out FILE target/shot[@x,y,w,h] ...');
  }
  const results = await loadResults(dir);
  const height = Number(opts.height || 900);
  const parts = [];
  let x = 0;
  for (const item of items) {
    const [tile, crop] = item.split('@');
    let img = sharp(path.join(dir, `${tile}.jpg`));
    if (crop) {
      const [left, top, width, h] = crop.split(',').map(Number);
      img = img.extract({ left, top, width, height: h });
    }
    const { data, info } = await img.resize({ height }).toBuffer({ resolveWithObject: true });
    const r = results.find((res) => res.id === tile.split('/')[0]);
    parts.push({ input: await labelPng(`${r?.label || tile.split('/')[0]} · ${tile.split('/')[1]}`, info.width), left: x, top: 0 });
    parts.push({ input: data, left: x, top: LABEL_H });
    x += info.width + 10;
  }
  const out = path.resolve(opts.out);
  await mkdir(path.dirname(out), { recursive: true });
  await sharp({ create: { width: x - 10, height: height + LABEL_H, channels: 3, background: '#ff00ff' } }).composite(parts).jpeg({ quality: 85 }).toFile(out);
  console.log(out);
}

async function video(client) {
  const dir = needRun(client);
  const target = positional[1];
  const results = await loadResults(dir);
  const r = results.find((x) => x.id === target);
  if (!r?.sessionIds.length || !isCloud(r.target)) throw new Error(`No BrowserStack session for ${target} in ${dir}`);
  const ids = r.sessionIds;
  const creds = requireCredentials();
  const id = ids[Number(opts.session || 0)];
  const s = await session(id, creds);
  const res = await fetch(s.video_url);
  if (!res.ok) throw new Error(`video download failed: ${res.status}`);
  const out = path.resolve(opts.out || path.join(os.homedir(), 'Downloads', `${client}-${path.basename(dir)}-${target}.mp4`));
  await writeFile(out, Buffer.from(await res.arrayBuffer()));
  console.log(`${out} (${s.duration}s, ${s.status}${ids.length > 1 ? `; session ${Number(opts.session || 0) + 1} of ${ids.length}, pick another with --session N` : ''})`);
}

async function init(client) {
  if (!opts.site) throw new Error('Pass --site with the address the run should start at.');
  if (opts.platform && !PLATFORMS[opts.platform]) throw new Error(`--platform must be one of ${Object.keys(PLATFORMS).join(', ')}`);
  const platform = opts.platform || (opts.theme || /\.myshopify\.com/.test(opts.site) ? 'shopify' : undefined);
  let { theme } = opts;
  if (platform === 'shopify' && !theme) {
    const found = themesFromToml(opts.repo || process.cwd(), opts.site);
    if (found.length !== 1) {
      throw new Error(found.length
        ? `More than one theme in shopify.theme.toml for ${opts.site}: ${found.map((f) => `${f.env} (${f.theme})`).join(', ')}. Pass --theme.`
        : 'No theme ID given and none found in shopify.theme.toml. Pass --theme ID, or --theme live.');
    }
    theme = found[0].theme;
    console.log(`theme ${theme} from [environments.${found[0].env}]`);
  }
  const { hostname, origin, pathname } = siteUrl(opts.site, platform);
  await discover({
    client,
    site: platform === 'shopify' ? hostname : `${origin}${pathname.replace(/\/$/, '')}`,
    platform,
    theme,
    name: opts.name,
    ticket: opts.ticket,
    admin: !!opts.admin,
    force: !!opts.force,
    auth: process.env.QA_SITE_AUTH,
  });
}

process.on('SIGINT', async () => {
  console.error('\nInterrupted; closing sessions');
  await Promise.all([...live].map(closeBrowser));
  process.exit(130);
});

try {
  const unset = Object.keys(opts).find((key) => opts[key] === true && !SWITCHES.includes(key));
  if (unset) throw new Error(`--${unset} needs a value`);
  switch (command) {
    case 'doctor':
      await doctor();
      break;
    case 'init':
      await init(needClient());
      break;
    case 'devices': {
      const { browsers, summary } = await browsersAndPlan(requireCredentials());
      console.log(summary);
      for (const t of resolveTargets(TARGETS, browsers)) console.log(`${t.id.padEnd(14)} ${t.tier.padEnd(6)} ${t.local ? 'local' : 'cloud'}  ${t.label}`);
      break;
    }
    case 'run':
      await run(needClient());
      break;
    case 'durations': {
      const client = needClient();
      await durations(client, needRun(client));
      break;
    }
    case 'usage':
      await usage();
      break;
    case 'sheets': {
      const dir = needRun(needClient());
      const { sheets, flags } = await buildContactSheets(dir);
      const { file } = await writeReport(dir);
      console.log(`${sheets.length} contact sheets (${Object.entries(count(sheets.map((s) => s.group))).map(([g, n]) => `${g} ${n}`).join(', ')}), ${flags.length} probe flags`);
      for (const f of flags) console.log(`${f.target.padEnd(13)} ${f.step.padEnd(24)} ${f.kind.padEnd(20)} ${f.detail.slice(0, 170)}`);
      console.log(`report: ${file}`);
      break;
    }
    case 'report': {
      const dir = needRun(needClient());
      const { file, findings } = await writeReport(dir);
      console.log(`report: ${file}${findings ? `\nqa sheet rows: ${path.join(dir, 'qa-sheet-browsers.json')}` : '\n(no findings.json yet)'}`);
      break;
    }
    case 'share': {
      const client = needClient();
      await writeSharePage(needRun(client), await loadConfig(client), { fragment: !!opts.fragment });
      break;
    }
    case 'compare':
      await compare(needClient());
      break;
    case 'video':
      await video(needClient());
      break;
    default:
      console.log(HELP);
      if (command && command !== 'help') process.exitCode = 1;
  }
} catch (err) {
  console.error(err.message || err);
  process.exitCode = 1;
}

// A browser that stopped answering leaves a connection open, and that would keep Node running.
process.exit();
