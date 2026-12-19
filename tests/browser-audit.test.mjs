import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import test from 'node:test';
import { normalize, siteUrl, startUrl } from '../skills/browser-audit/scripts/lib/config.mjs';
import { PLATFORMS } from '../skills/browser-audit/scripts/lib/platforms.mjs';
import { auditsFolder, runDir } from '../skills/browser-audit/scripts/lib/paths.mjs';

const example = (platform) => JSON.parse(readFileSync(new URL(`../skills/browser-audit/references/example-${platform}.json`, import.meta.url), 'utf8'));
const page = { id: 'home', path: '/' };

test('the example settings are valid', () => {
  for (const platform of ['shopify', 'magento']) assert.equal(normalize(example(platform)).platform, platform);
});

test('a Shopify handle becomes its myshopify address, and nothing else does', () => {
  assert.equal(siteUrl('example-outfitters', 'shopify').hostname, 'example-outfitters.myshopify.com');
  assert.equal(siteUrl('www.example.test/en/', 'magento').href, 'https://www.example.test/en');
  assert.equal(siteUrl('http://localhost:8080', 'site').origin, 'http://localhost:8080');
});

test('a run starts at the path the site lives under, or at the theme preview', () => {
  assert.equal(startUrl(normalize(example('magento'))), 'https://www.example.test/en/');
  assert.match(startUrl(normalize(example('shopify'))), /\/\?preview_theme_id=123456789012&pb=0$/);
});

test('settings that would fail partway through a paid run are refused', () => {
  const refuse = (raw, why) => assert.throws(() => normalize(raw), why);
  refuse({ site: 'example.test', platform: 'wix', pages: [page] }, /"platform" must be one of/);
  refuse({ site: 'example', platform: 'shopify', pages: [page] }, /"theme" must be/);
  refuse({ site: 'example.test', platform: 'magento', theme: 1, pages: [page] }, /only for Shopify/);
  refuse({ site: 'https://demo:secret@example.test', platform: 'site', pages: [page] }, /QA_SITE_AUTH/);
  refuse({ site: 'example.test', platform: 'site', pages: [page, page] }, /duplicate page id/);
  refuse({ site: 'example.test', platform: 'magento', pages: [{ id: 'cart', type: 'cart', product: 'hammer' }] }, /product's path/);
  refuse({ site: 'example.test', platform: 'site', pages: [{ id: 'cart', type: 'cart', product: '/mug' }] }, /"cart": "\/\.\.\."[\s\S]*addToCart/);
});

test("a site's own selectors and paths win over the platform's", () => {
  const config = normalize({ ...example('magento'), selectors: { addToCart: '.buy' }, paths: { cart: '/bag/' } });
  assert.equal(config.selectors.addToCart, '.buy');
  assert.equal(config.selectors.option, PLATFORMS.magento.selectors.option);
  assert.deepEqual(config.paths, { ...PLATFORMS.magento.paths, cart: '/bag/' });
});

test('dated runs sit beside the other audits, and trials stay in the browser folder', () => {
  process.env.CLAUDIT_AUDITS = '~/audits';
  assert.equal(auditsFolder(), `${homedir()}/audits`);
  assert.equal(runDir('example', '2026-12-18'), `${homedir()}/audits/example/2026-12-18-browser`);
  assert.equal(runDir('example', '2026-12-18-fixes'), `${homedir()}/audits/example/2026-12-18-browser-fixes`);
  assert.equal(runDir('example', 'dry-1'), `${homedir()}/audits/example/browser/runs/dry-1`);
});
