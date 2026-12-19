import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { DEFAULT_TARGETS } from './devices.mjs';
import { configFile } from './paths.mjs';
import { PLATFORMS } from './platforms.mjs';
import { STEPS } from './steps.mjs';

export function siteUrl(site, platform) {
  let s = String(site).trim().replace(/\/+$/, '');
  if (platform === 'shopify' && !/[.:]/.test(s)) s += '.myshopify.com';
  const url = new URL(/^https?:\/\//.test(s) ? s : `https://${s}`);
  if (url.username || url.password) throw new Error('Leave the sign-in out of the site address; set QA_SITE_AUTH=user:password instead.');
  return url;
}

export async function loadConfig(client, overrides = {}) {
  const file = configFile(client);
  if (!existsSync(file)) throw new Error(`No settings for ${client} at ${file}. Run \`bs init ${client} --site <address>\` first.`);
  return normalize({ ...JSON.parse(await readFile(file, 'utf8')), ...overrides }, file);
}

export function normalize(raw, file = 'config.json') {
  const problems = [];
  const platform = PLATFORMS[raw.platform];
  const paths = { ...platform?.paths, ...raw.paths };
  const selectors = { ...platform?.selectors, ...raw.selectors };
  const productPath = (product) => (product.startsWith('/') || !paths.product ? product : paths.product.replace('{handle}', product));
  let url;
  if (!platform) problems.push(`"platform" must be one of ${Object.keys(PLATFORMS).join(', ')}`);
  if (!raw.site) problems.push('missing "site" (the address the run starts at)');
  else {
    try {
      url = siteUrl(raw.site, raw.platform);
    } catch (err) {
      problems.push(`"site": ${err.message}`);
    }
  }
  if (raw.platform === 'shopify' && raw.theme !== 'live' && !Number(raw.theme)) problems.push('"theme" must be a theme ID or "live"');
  if (raw.platform !== 'shopify' && raw.theme !== undefined) problems.push('"theme" is only for Shopify');
  if (!Array.isArray(raw.pages) || !raw.pages.length) problems.push('"pages" must list at least one page');

  const ids = new Set();
  for (const page of raw.pages || []) {
    if (!page.id) problems.push(`a page has no "id": ${JSON.stringify(page)}`);
    if (ids.has(page.id)) problems.push(`duplicate page id "${page.id}"`);
    ids.add(page.id);
    if (/[^a-z0-9-]/.test(page.id || '')) problems.push(`page id "${page.id}" should be lowercase letters, digits, and hyphens`);
    const type = page.type || 'page';
    if (!STEPS[type]) problems.push(`page "${page.id}" has unknown type "${type}"`);
    if (type === 'page' && !page.path) problems.push(`page "${page.id}" needs a "path"`);
    if (type === 'search' && !page.query) problems.push(`search step "${page.id}" needs a "query"`);
    if (type !== 'cart') continue;
    if (!page.product) problems.push(`cart step "${page.id}" needs a "product"`);
    else if (!productPath(page.product).startsWith('/')) problems.push(`cart step "${page.id}" needs the product's path, like "/canvas-tote.html"`);
    if (platform && !paths.cart) problems.push(`cart step "${page.id}" needs "paths": { "cart": "/..." } in the settings`);
    if (platform && !paths.add && !selectors.addToCart) problems.push(`cart step "${page.id}" needs selectors.addToCart`);
  }
  if (problems.length) throw new Error(`${file}:\n  - ${problems.join('\n  - ')}`);

  return {
    ...raw,
    origin: url.origin,
    basePath: url.pathname.replace(/\/$/, ''),
    theme: Number(raw.theme) || raw.theme,
    name: raw.name || url.hostname,
    viewport: { width: 1440, height: 800, ...raw.viewport },
    targets: raw.targets || DEFAULT_TARGETS,
    popup: { wait: 0, ...raw.popup },
    paths,
    selectors,
    probe: [...platform.watch, ...(raw.probe || [])],
    pages: raw.pages.map((p) => ({ type: 'page', ...p, ...(p.product && { product: productPath(p.product) }) })),
  };
}

export function previewUrl(config, url) {
  if (!config.theme || config.theme === 'live') return url;
  return `${url}${url.includes('?') ? '&' : '?'}preview_theme_id=${config.theme}&pb=0`;
}

export const startUrl = (config) => previewUrl(config, `${config.origin}${config.basePath}/`);

export function pathInSite(config, pathname) {
  if (pathname === config.basePath) return '/';
  return pathname.startsWith(`${config.basePath}/`) ? pathname.slice(config.basePath.length) : null;
}
