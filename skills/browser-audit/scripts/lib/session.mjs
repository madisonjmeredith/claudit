import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathInSite, previewUrl, startUrl } from './config.mjs';
import { Builder, Key, chrome, sharp } from './deps.mjs';
import { readJson } from './paths.mjs';
import { PROBE, SCROLL_AND_SETTLE, SHOT_INFO, STABILIZE, WAIT_FOR, inPage, landedScript } from './probe.mjs';
import { STEPS } from './steps.mjs';

export const withoutSignIn = (url) => url.replace(/^(https?:\/\/)[^/@]*@/, '$1');

export async function checkSignIn(config) {
  const headers = config.auth ? { authorization: `Basic ${Buffer.from(config.auth).toString('base64')}` } : {};
  const res = await fetch(startUrl(config), { headers }).catch(() => null);
  if (res?.status !== 401) return;
  throw new Error(config.auth ? 'The site did not accept the sign-in in QA_SITE_AUTH.' : 'The site asks for a sign-in. Set QA_SITE_AUTH=user:password.');
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const CAP_MS = { full: 12 * 60_000, short: 5 * 60_000 };
const STEP_SECONDS = 150;
const SCRIPT_MS = 30_000;

export const live = new Set();

function fatal(message) {
  return Object.assign(new Error(message), { fatal: true });
}

export async function within(seconds, message, work) {
  let timer;
  const late = new Promise((_, reject) => {
    timer = setTimeout(() => reject(fatal(message)), seconds * 1000);
  });
  try {
    return await Promise.race([work, late]);
  } finally {
    clearTimeout(timer);
  }
}

const fitsDesktop = (target) => target.group === 'desktop' || (target.local === 'chrome' && !target.emulate);

async function fitViewport(driver, viewport) {
  let { width, height } = viewport;
  for (let i = 0; i < 3; i++) {
    await driver.manage().window().setRect({ x: 0, y: 0, width, height });
    const v = await driver.executeScript('return { w: window.innerWidth, h: window.innerHeight };');
    if (v.w === viewport.width && v.h === viewport.height) return;
    width += viewport.width - v.w;
    height += viewport.height - v.h;
  }
}

function newDriver(target, { config, runName, creds, headless }) {
  if (target.local === 'chrome') {
    const options = new chrome.Options()
      .addArguments(
        '--disable-blink-features=AutomationControlled',
        '--disable-backgrounding-occluded-windows',
        '--disable-renderer-backgrounding',
        '--disable-background-timer-throttling',
      )
      .excludeSwitches('enable-automation');
    if (headless) options.addArguments('--headless=new');
    if (/^(localhost|127\.0\.0\.1|.+\.(test|local|localhost))$/.test(new URL(config.origin).hostname)) options.setAcceptInsecureCerts(true);
    if (target.emulate) {
      options.setMobileEmulation({
        deviceMetrics: { width: target.emulate.width, height: target.emulate.height, pixelRatio: target.emulate.pixelRatio, touch: true },
        clientHints: { platform: 'Android', mobile: true, platformVersion: '15', model: 'Pixel 9' },
      });
      options.addArguments(`--window-size=${target.emulate.width + 80},${target.emulate.height + 160}`);
    } else {
      options.addArguments(`--window-size=${config.viewport.width},${config.viewport.height + 140}`);
    }
    return new Builder().forBrowser('chrome').setChromeOptions(options).build();
  }
  if (target.local === 'safari') return new Builder().forBrowser('safari').build();

  const { browserName, browserVersion, ...rest } = target.caps;
  const quiet = { args: ['--disable-blink-features=AutomationControlled'], excludeSwitches: ['enable-automation'] };
  const vendor = !rest.deviceName && { Chrome: 'goog:chromeOptions', Edge: 'ms:edgeOptions' }[browserName];
  return new Builder()
    .usingServer('https://hub-cloud.browserstack.com/wd/hub')
    .withCapabilities({
      browserName,
      ...(browserVersion ? { browserVersion } : {}),
      ...(vendor ? { [vendor]: quiet } : {}),
      'bstack:options': {
        ...rest,
        userName: creds.user,
        accessKey: creds.key,
        projectName: config.name,
        buildName: `${config.ticket ? `${config.ticket} ` : ''}visual ${runName}`,
        sessionName: `${target.id} (${target.tier})`,
        idleTimeout: 60,
        consoleLogs: 'errors',
        ...(target.group === 'desktop' ? { resolution: '1920x1080' } : {}),
      },
    })
    .build();
}

export async function buildDriver(target, { config, runName, creds = {}, headless = false }) {
  const driver = await newDriver(target, { config, runName, creds, headless });
  live.add(driver);
  await driver.manage().setTimeouts({ pageLoad: 60_000, script: SCRIPT_MS });
  if (fitsDesktop(target)) await fitViewport(driver, config.viewport);
  return driver;
}

export async function closeBrowser(driver) {
  await within(15, 'the browser did not close', driver.quit()).catch(() => {});
  live.delete(driver);
}

export function makeContext(driver, target, config, dir, log) {
  let base = null;
  let popupSettled = !config.popup.open || !config.popup.wait;
  let step = { notes: [], tiles: [], overflowShots: [], widths: [] };
  let encodes = [];
  const landed = landedScript(config.popup.suppress);
  // Safari reports the window as gone when a page is replaced partway through a call.
  const replaced = (err) => /no ?such ?window/i.test(`${err.name} ${err.message}`);
  const steady = async (call) => {
    try {
      return await call();
    } catch (err) {
      if (!replaced(err)) throw err;
      await sleep(1500);
      return call();
    }
  };
  const exec = (script, ...args) => steady(() => driver.executeScript(script, ...args));
  const execAsync = (script, ...args) => steady(() => driver.executeAsyncScript(script, ...args));
  const run = (expr, ...args) => exec(inPage(expr), ...args);
  const waitInPage = (selector, shown, ms) => execAsync(WAIT_FOR, selector, shown, Math.min(ms, SCRIPT_MS - 5000));
  const scriptClick = (el) => driver.executeScript('arguments[0].click();', el).catch((err) => {
    if (!replaced(err)) throw err;
  });
  const signedIn = (url) => {
    if (!config.auth) return url;
    const [user, ...password] = config.auth.split(':');
    return Object.assign(new URL(url), { username: encodeURIComponent(user), password: encodeURIComponent(password.join(':')) }).href;
  };

  const ctx = {
    target,
    config,
    sleep,
    exec,
    set step(value) {
      step = value;
    },
    get hasPage() {
      return base !== null;
    },
    note(msg) {
      step.notes.push(msg);
      log(`  note: ${msg}`);
    },

    async load(url) {
      await driver.get(base ? url : signedIn(url));
      let info = await exec(landed);
      const end = Date.now() + 25_000;
      while (info.blocked) {
        if (Date.now() > end) throw fatal(`bot protection did not clear at ${url}`);
        await sleep(1500);
        info = await exec(landed);
      }
      if (config.platform === 'shopify' && info.path === '/password' && !/\/password/.test(url)) {
        if (!config.password) throw fatal('the storefront is password-protected; add its password to the settings as "password"');
        const field = await exec(
          `return document.querySelector('form[action*="/password"] input[type="password"]');`,
        );
        if (!field) throw fatal('the storefront password page has no password field the runner recognizes');
        await driver.executeScript('arguments[0].value = arguments[1]; arguments[0].form.submit();', field, config.password);
        await sleep(2500);
        await driver.get(url);
        info = await exec(landed);
        if (info.path === '/password') throw fatal('the storefront password in the settings was not accepted');
      }
      return info;
    },

    async checkTheme(url, info) {
      if (previewUrl(config, url) === url || info.build?.id === config.theme) return;
      const retried = await ctx.load(previewUrl(config, url));
      if (retried.build?.id !== config.theme) throw fatal(`wrong theme (${retried.build?.id}) at ${url}`);
    },

    async goto(to) {
      if (!base) {
        const start = startUrl(config);
        const info = await ctx.load(start);
        base = info.origin + config.basePath;
        await ctx.checkTheme(start, info);
        if (to === '/') return;
      }
      const url = to.startsWith('http') ? to : base + to;
      await ctx.checkTheme(url, await ctx.load(url));
    },

    async path() {
      const { pathname } = new URL(await driver.getCurrentUrl());
      return pathInSite(config, pathname) || pathname;
    },

    first: (selector) => run('firstVisible(arguments[0])', selector),
    all: (selector) => run('allVisible(arguments[0])', selector),
    visible: (selector) => run('!!firstVisible(arguments[0])', selector),
    variantId: () => run('variantId()'),
    cartLooksEmpty: () => run('cartLooksEmpty()'),
    pickOption: (selector, index) => run('pickOption(arguments[0], arguments[1])', selector, index),
    snapshot: () => run('snapshotVisible()'),
    freshArea: () => run('freshArea()'),
    waitVisible: (selector, ms) => waitInPage(selector, true, ms),
    waitFor: (selector, ms) => waitInPage(selector, false, ms),

    expanded(selector) {
      return exec(
        'try { return Array.from(document.querySelectorAll(arguments[0])).some((b) => b.getAttribute("aria-expanded") === "true"); } catch (e) { return false; }',
        selector,
      );
    },

    async click(el) {
      await driver.executeScript(`
        window.__bsClick = 'waiting';
        arguments[0].addEventListener('click', () => { window.__bsClick = 'landed'; }, { once: true, capture: true });`, el);
      await el.click().catch(() => {});
      // Safari can accept a click and never send it to the page, with no error.
      for (let i = 0; i < 4; i++) {
        if (i) await sleep(200);
        const state = await driver.executeScript('return window.__bsClick;').catch(() => 'navigating');
        if (state !== 'waiting') return;
      }
      await scriptClick(el);
    },

    async retryStale(selector, act) {
      for (let attempt = 0; attempt < 3; attempt++) {
        const el = await ctx.first(selector);
        if (!el) return false;
        try {
          await act(el);
          return true;
        } catch (err) {
          if (!/stale/i.test(String(err.message))) throw err;
          await sleep(400);
        }
      }
      return false;
    },

    press(selector, { script = false } = {}) {
      return ctx.retryStale(selector, (el) => (script ? scriptClick(el) : ctx.click(el)));
    },

    async chooseOptions() {
      const chosen = [];
      for (let i = 0; i < 6; i++) {
        const value = await run('chooseNextOption()');
        if (!value) break;
        chosen.push(value);
        await sleep(600);
      }
      return chosen;
    },

    async pressWhenReady(selector, ms = 10_000) {
      for (const end = Date.now() + ms; Date.now() < end; await sleep(500)) {
        const el = await run('bringIntoView(arguments[0])', selector);
        if (!el) continue;
        await ctx.click(el);
        return true;
      }
      return false;
    },

    async enter() {
      await driver.actions().sendKeys(Key.ENTER).perform();
      await sleep(2500);
      const info = await exec(landed);
      if (info.blocked) throw fatal('bot protection blocked the search results');
    },

    async hover(el) {
      await driver.actions({ async: true }).move({ origin: el }).perform();
    },

    async unhover() {
      await driver.actions({ async: true }).move({ x: 5, y: 600 }).perform().catch(() => {});
    },

    async open(trigger, { opens, minArea = 0.04, hover = false, settle = 900 } = {}) {
      await ctx.snapshot();
      if (typeof trigger === 'string') {
        if (!(await ctx.press(trigger))) return { acted: false, opened: false };
      } else if (hover) {
        await ctx.hover(trigger);
      } else {
        await ctx.click(trigger);
      }
      const byClass = opens ? await ctx.waitVisible(opens, 4000) : false;
      await sleep(settle);
      const opened = byClass || (typeof trigger === 'string' && (await ctx.expanded(trigger))) || (await ctx.freshArea()) >= minArea;
      return { acted: true, opened };
    },

    async scrollTop() {
      await exec(`window.scrollTo({ top: 0, behavior: 'instant' });`);
    },

    async closePopup(why) {
      const { open, close } = config.popup;
      if (!open || !(await ctx.visible(open))) return true;
      const ways = [
        ...(close ? [
          async () => (await ctx.first(close))?.click(),
          () => driver.executeScript('document.querySelectorAll(arguments[0]).forEach((b) => b.click());', close),
        ] : []),
        () => driver.actions().sendKeys(Key.ESCAPE).perform(),
      ];
      for (const way of ways) {
        await way().catch(() => {});
        await sleep(600);
        if (await ctx.visible(open)) continue;
        if (why) ctx.note(`closed the popup (${why})`);
        return true;
      }
      ctx.note(`popup is still open after every way of closing it${why ? ` (${why})` : ''}`);
      return false;
    },

    async settlePopup() {
      if (popupSettled) {
        await ctx.closePopup('it reappeared');
        return;
      }
      popupSettled = true;
      await ctx.waitVisible(config.popup.open, config.popup.wait * 1000);
      await ctx.closePopup('');
    },

    async popupShot(name) {
      popupSettled = true;
      const { open, wait } = config.popup;
      if (!open) {
        ctx.note('this page asks for the popup, but the settings have no popup.open selector');
        return;
      }
      if (!(await ctx.waitVisible(open, Math.max(wait, 1) * 1000))) {
        ctx.note(`popup did not appear within ${wait}s`);
        return;
      }
      await sleep(800);
      await ctx.shot(`${name}-popup`);
      await ctx.closePopup('');
    },

    async shot(name, { tile = false, view } = {}) {
      view ??= await exec(SHOT_INFO);
      const png = Buffer.from(await steady(() => driver.takeScreenshot()), 'base64');
      if (view.overflow && !tile) step.overflowShots.push(name);
      step.widths.push(view.vw);
      step.tiles.push(`${name}.jpg`);
      encodes.push(sharp(png)
        .resize({ width: view.vw >= 1000 ? view.vw : view.vw * 2, withoutEnlargement: true })
        .jpeg({ quality: 82 })
        .toFile(path.join(dir, `${name}.jpg`)));
    },

    async flush() {
      const pending = encodes;
      encodes = [];
      await Promise.all(pending);
    },

    async capture(name, { maxTiles = 12 } = {}) {
      await ctx.settlePopup();
      const settled = await execAsync(STABILIZE);
      if (settled.pendingImages) ctx.note(`${settled.pendingImages} images still loading at capture`);
      await ctx.closePopup('it appeared during capture').catch(() => {});
      step.probe = await exec(PROBE, config.probe);

      const stride = Math.floor(step.probe.viewport.h * 0.8);
      const last = Math.max(0, step.probe.docHeight - step.probe.viewport.h);
      const offsets = [];
      for (let y = 0; y < last; y += stride) offsets.push(y);
      offsets.push(last);
      if (offsets.length > maxTiles) {
        step.truncated = `${offsets.length} tiles needed, ${maxTiles} captured (top of the page plus the footer)`;
        offsets.splice(maxTiles - 1, offsets.length - maxTiles);
      }
      for (const [i, y] of offsets.entries()) {
        const view = i ? await execAsync(SCROLL_AND_SETTLE, y) : { vw: step.probe.viewport.w, overflow: step.probe.overflowX };
        await ctx.shot(`${name}-${String(i).padStart(2, '0')}`, { tile: true, view });
      }
      await ctx.flush();
    },
  };
  return ctx;
}

export async function runTarget(target, { config, runName, dir: runDirPath, creds, onlySteps = [], headless = false }) {
  const dir = path.join(runDirPath, target.id);
  await mkdir(dir, { recursive: true });
  const log = (msg) => console.log(`[${target.id}] ${msg}`);
  const resultFile = path.join(dir, 'result.json');
  const previous = onlySteps.length ? await readJson(resultFile, null) : null;
  const kept = previous ? previous.steps.filter((s) => !onlySteps.includes(s.id)) : [];
  const order = (s) => config.pages.findIndex((p) => p.id === s.id);
  const result = {
    target,
    site: config.origin + config.basePath,
    platform: config.platform,
    theme: config.theme,
    startedAt: new Date().toISOString(),
    steps: [],
    skipped: [],
    sessionIds: previous?.sessionIds || [],
  };
  const save = () => writeFile(resultFile, JSON.stringify(
    { ...result, steps: [...kept, ...result.steps].sort((a, b) => order(a) - order(b)) }, null, 1));

  const started = Date.now();
  const cap = CAP_MS[target.tier];
  let driver;
  let killTimer;
  try {
    driver = await buildDriver(target, { config, runName, creds, headless });
    killTimer = setTimeout(() => {
      log('hard time cap reached; quitting');
      driver.quit().catch(() => {});
    }, cap + 90_000);
    const sessionId = (await driver.getSession()).getId();
    result.sessionIds.push(sessionId);
    log(`session ${sessionId} started in ${Math.round((Date.now() - started) / 1000)}s`);

    const ctx = makeContext(driver, target, config, dir, log);
    for (const page of config.pages) {
      if (target.tier === 'short' && !page.short) continue;
      if (onlySteps.length && !onlySteps.includes(page.id)) continue;
      if (Date.now() - started > cap) {
        result.skipped.push(page.id);
        continue;
      }
      const step = { id: page.id, type: page.type, tiles: [], notes: [], overflowShots: [], widths: [] };
      ctx.step = step;
      result.steps.push(step);
      const t0 = Date.now();
      try {
        await within(STEP_SECONDS, `step took over ${STEP_SECONDS}s; ending the session`, STEPS[page.type](ctx, page));
      } catch (err) {
        step.error = String(err.message || err).split('\n')[0].slice(0, 400);
        log(`  ${page.id} failed: ${step.error}`);
        if (err.fatal || /invalid session|session.*(deleted|not found|terminated)|ECONNREFUSED|communicate to node/i.test(step.error)) {
          result.fatal = step.error;
        }
      }
      await ctx.flush().catch(() => {});
      step.ms = Date.now() - t0;
      if (result.fatal) break;
      log(`${page.id}: ${step.tiles.length} shots, ${Math.round(step.ms / 1000)}s`);
      await save();
    }

    if (!target.local) {
      const failed = result.steps.filter((s) => s.error).length;
      const status = result.fatal || failed ? 'failed' : 'passed';
      const reason = result.fatal || (failed ? `${failed} steps failed` : 'all steps captured');
      await driver
        .executeScript(`browserstack_executor: ${JSON.stringify({ action: 'setSessionStatus', arguments: { status, reason } })}`)
        .catch(() => {});
    }
  } catch (err) {
    result.fatal = String(err.message || err).split('\n')[0].slice(0, 600);
    log(`fatal: ${result.fatal}`);
  } finally {
    clearTimeout(killTimer);
    if (driver) await closeBrowser(driver);
  }

  result.wallMs = Date.now() - started;
  if (result.skipped.length) log(`skipped at the time cap: ${result.skipped.join(', ')}`);
  await save();
  log(`done in ${Math.round(result.wallMs / 1000)}s`);
  return result;
}
