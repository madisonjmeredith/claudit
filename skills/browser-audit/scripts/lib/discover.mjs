import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { plural } from '../../../../shared/scripts/lib.mjs';
import { normalize, pathInSite } from './config.mjs';
import { targetsById } from './devices.mjs';
import { DISCOVER_HELPERS } from './discover-page.mjs';
import { configFile, settingsDir } from './paths.mjs';
import { IN_PAGE_HELPERS } from './probe.mjs';
import { mode } from './results.mjs';
import { buildDriver, checkSignIn, closeBrowser, makeContext, sleep, within, withoutSignIn } from './session.mjs';
import { adminData } from './shopify-admin.mjs';
import { addProduct, onCartPage, typeSearch } from './steps.mjs';

const say = (msg) => console.log(`- ${msg.trim()}`);

const tidy = (text, address) => {
  const t = String(text || '').trim();
  const half = t.slice(0, Math.floor(t.length / 2)).trim();
  if (half && t === `${half} ${half}`) return half;
  return t || address.split('/').filter(Boolean).pop().replace(/\.html$/, '').replace(/-/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
};

const slug = (s) => String(s).split('/').filter(Boolean).pop()?.toLowerCase().replace(/\.html$/, '').replace(/[^a-z0-9]+/g, '-').slice(0, 32).replace(/^-|-$/g, '') || 'x';

function pickQuery(titles) {
  const stop = new Set(['with', 'from', 'your', 'this', 'that', 'pack', 'size', 'inch', 'and', 'the', 'for', 'about', 'contact', 'home', 'shop', 'more', 'view', 'learn']);
  return mode(titles.flatMap((t) => String(t).toLowerCase().match(/[a-z]{4,}/g) || []).filter((w) => !stop.has(w))) ?? 'a';
}

const PICKERS = { shopify: shopifyPages, magento: magentoPages, site: sitePages };

export async function discover({ client, site, platform, theme, name, ticket, admin, force, auth }) {
  const outDir = path.join(settingsDir(client), 'discovery');
  await mkdir(outDir, { recursive: true });
  const [desktop, phone] = targetsById(['debug-desktop', 'debug-phone']);
  const draftConfig = () => ({ ...normalize({ name, site, platform: platform || 'site', theme, ticket, pages: [{ id: 'home', path: '/' }] }), auth });
  const config = draftConfig();
  await checkSignIn(config);

  const shots = [];
  const found = {};
  const keep = (key, selector) => {
    if (!selector || (found[key] || '').split(', ').includes(selector)) return;
    found[key] = [found[key], selector].filter(Boolean).join(', ');
    config.selectors[key] = found[key];
  };

  const picked = await withBrowser(desktop, config, outDir, shots, async (s) => {
    await s.ctx.goto('/');
    if (!platform) {
      platform = await s.call('detectPlatform()');
      if (platform === 'shopify') theme = 'live';
      say(`platform: ${platform}${platform === 'site' ? ' (none we know, so the basic mode)' : ''}`);
    }
    const adminInfo = admin && platform === 'shopify' ? await readAdmin(site, theme) : null;
    name ||= adminInfo?.shop?.name;
    Object.assign(config, draftConfig());

    const build = await s.call('currentBuild()');
    say(`desktop loaded ${withoutSignIn(await s.driver.getCurrentUrl())}${build ? ` on ${build.name}${build.role ? ` (${build.id}, ${build.role})` : ''}` : ''}`);
    await findPopup(s, config);
    keep('searchButton', await s.call('findSearchButton()'));
    keep('cartButton', await s.call('findCartButton()'));
    await findMenu(s, config, keep);

    const pages = await PICKERS[platform]({ ...s, keep, adminInfo });
    const query = pickQuery(pages.titles);
    await s.ctx.goto('/');
    await s.ctx.closePopup('').catch(() => {});
    const searchable = await typeSearch(s.ctx, query);
    if (searchable) await s.ctx.shot('search');
    say(`search: button "${found.searchButton}", ${searchable ? 'field found' : 'NO visible search field'}, query "${query}"`);
    if (pages.product) await findOptions(s, config, keep, pages);
    if (pages.cart) await findCart(s, config, keep, pages.cart);
    return { ...pages, query: searchable && query };
  });

  await withBrowser(phone, config, outDir, shots, async (s) => {
    await s.ctx.goto('/');
    await s.ctx.settlePopup();
    const menuButton = await s.call('findMenuButton()');
    keep('menuButton', menuButton);
    keep('searchButton', await s.call('findSearchButton()'));
    keep('cartButton', await s.call('findCartButton()'));
    if (menuButton) await findDrawer(s, keep, menuButton);
    else say('NO phone menu button found; set selectors.menuButton by hand');
    if (found.desktopMenu && (await s.ctx.first(found.desktopMenu))) {
      say('the desktop dropdown selector also matches on a phone; narrow it so phones use the menu button');
    }
  });

  const draft = {
    name: config.name,
    site,
    platform,
    theme: config.theme,
    ticket,
    popup: config.popup,
    selectors: found,
    pages: [
      { id: 'home', label: 'Home', path: '/', short: true, ...(config.popup.open ? { popup: true } : {}), maxTiles: 18 },
      ...(found.menuButton || found.desktopMenu ? [{ id: 'nav', type: 'nav', label: 'Navigation', short: true }] : []),
      ...(picked.query ? [{ id: 'search', type: 'search', label: 'Search', query: picked.query }] : []),
      ...picked.pages,
      ...(picked.cart ? [{ id: 'cart', type: 'cart', label: 'Cart', ...picked.cart }] : []),
      { id: 'not-found', label: '404 page', path: '/qa-missing-page-check', maxTiles: 4 },
    ],
  };
  normalize(draft);

  const target = configFile(client);
  const file = existsSync(target) && !force ? path.join(path.dirname(target), 'config.draft.json') : target;
  await writeFile(file, JSON.stringify(draft, null, 2) + '\n');
  console.log(`\nWrote ${file}${file !== target ? ' (settings already existed; compare and merge by hand)' : ''}`);
  console.log(`Screenshots to check: ${shots.map((f) => path.join(outDir, f)).join(', ') || 'none'}`);
}

async function withBrowser(target, config, outDir, shots, act) {
  const driver = await buildDriver(target, { config });
  try {
    const ctx = makeContext(driver, target, config, outDir, say);
    ctx.step = { notes: [], tiles: shots, overflowShots: [], widths: [] };
    const call = (expr, ...args) => ctx.exec(`${IN_PAGE_HELPERS}\n${DISCOVER_HELPERS}\nreturn ${expr};`, ...args);
    const inSite = (links) => links.map((l) => ({ ...l, path: pathInSite(config, l.path) })).filter((l) => l.path);
    return await within(300, 'The browser stopped answering. Run this again.', act({ driver, ctx, call, inSite }).then(async (result) => {
      await ctx.flush();
      return result;
    }));
  } finally {
    await closeBrowser(driver);
  }
}

async function readAdmin(site, theme) {
  try {
    const info = await adminData(site);
    say(`Admin API: ${info.products.length} active products, ${info.collections.length} collections`);
    const known = info.themes.find((t) => t.id.endsWith(`/${theme}`));
    if (theme !== 'live' && !known) say(`WARNING: theme ${theme} is not in this store's theme list`);
    if (known) say(`theme ${theme} is "${known.name}" (${known.role.toLowerCase()})`);
    return info;
  } catch (err) {
    say(`Admin API unavailable (${String(err.stderr || err.message).trim().split('\n').pop().slice(0, 160)}); product templates come from storefront links instead`);
    return null;
  }
}

async function findPopup({ ctx, call }, config) {
  let popup = null;
  for (let i = 0; i < 24 && !popup; i++) {
    await sleep(500);
    popup = await call('findPopup()');
  }
  if (!popup) {
    say('no popup appeared within 12 seconds on desktop');
    return;
  }
  await ctx.shot('popup');
  Object.assign(config.popup, { wait: 10, open: popup.open, close: popup.close });
  const closed = await ctx.closePopup('');
  say(`popup found: open "${popup.open}", close "${popup.close}"${popup.hasEmail ? ' (has an email field)' : ''}; ${closed ? 'it closed' : 'it did NOT close; fix popup.close'}`);
}

async function findMenu({ ctx, call }, config, keep) {
  const menu = await call('findDesktopMenu()');
  const menuButton = await call('findMenuButton()');
  if (!menu) {
    keep('menuButton', menuButton);
    say(`no desktop dropdown menu found${menuButton ? `; desktop has a menu button "${menuButton}", so the nav step opens that instead` : ''}`);
    return;
  }
  keep('desktopMenu', menu.selector);
  const isDropdown = 'return [...document.querySelectorAll(arguments[0])].some((e) => e.matches(arguments[1]))';
  if (menuButton && !(await ctx.exec(isDropdown, menu.selector, menuButton))) keep('menuButton', menuButton);
  const first = await ctx.first(menu.selector);
  if (first) {
    await ctx.hover(first);
    await sleep(1000);
    await ctx.shot('desktop-menu');
    await ctx.unhover();
  }
  say(`desktop menu: "${menu.selector}" matches ${plural(menu.count, 'dropdown')}${menu.partial ? ' (only the first; check it)' : ''}`);
}

async function findDrawer({ ctx, call }, keep, menuButton) {
  const { acted } = await ctx.open(menuButton, { settle: 1200 });
  if (!acted) {
    say(`could not press the phone menu button "${menuButton}"; check selectors.menuButton`);
    return;
  }
  const drawer = await call('newlyVisible(0.25)');
  await ctx.shot('mobile-menu');
  keep('menuOpen', drawer?.selector);
  keep('menuExpand', drawer?.toggle);
  if (drawer?.toggle && (await ctx.press(drawer.toggle))) {
    await sleep(800);
    await ctx.shot('mobile-menu-expanded');
  }
  say(`phone menu: button "${menuButton}", drawer "${drawer?.selector}", submenu toggle "${drawer?.toggle}"`);
}

async function findOptions({ ctx, call }, config, keep, { product, pages }) {
  await ctx.goto(product.path);
  await sleep(3000);
  const options = await call('findOptions()');
  if (!options) {
    say(`no product options found on ${product.path}; the product step won't pick one`);
    return;
  }
  const standard = config.selectors.option && !options.app && (await ctx.exec('return document.querySelectorAll(arguments[0]).length', config.selectors.option));
  if (!standard) keep('option', options.selector);
  pages.find((p) => p.path === product.path).pickOption = 2;
  say(`product options on ${product.path}: ${standard ? 'the standard ones' : `"${options.selector}"`} (${options.count} choices${options.app ? ', from an app' : ''})`);
}

async function findCart({ ctx, call }, config, keep, cart) {
  const { product } = cart;
  try {
    Object.assign(cart, await addProduct(ctx, { id: 'cart', product }));
  } catch (err) {
    say(`${err.message} on ${product}; check the cart step's product`);
    return;
  }
  say('added one item to a cart on this site to find the cart drawer');
  const { cartButton } = config.selectors;
  if (!cartButton) return;
  if (await onCartPage(ctx)) await ctx.goto(product);
  await ctx.closePopup('').catch(() => {});
  await ctx.scrollTop();
  const { acted } = await ctx.open(cartButton, { settle: 1600 });
  if (!acted) {
    say(`could not press the cart button "${cartButton}"; check selectors.cartButton`);
  } else if (await onCartPage(ctx)) {
    say('the cart button goes to the cart page (no drawer)');
  } else {
    const drawer = await call('newlyVisible(0.04)');
    keep('cartOpen', drawer?.selector);
    if (drawer) await ctx.shot('cart-drawer');
    say(drawer ? `cart drawer: "${drawer.selector}"` : 'clicking the cart button showed nothing new; check selectors.cartButton');
  }
}

const listing = (i, page) => ({ ...page, ...(i ? { maxTiles: 8 } : { short: true, maxTiles: 12 }) });
const product = (i, page) => ({ ...page, ...(i ? { maxTiles: 6 } : { short: true, maxTiles: 18 }) });
const minor = (page) => ({ ...page, maxTiles: 6 });
const contactPage = (links) => {
  const link = links.find((l) => /contact/.test(l.path));
  return link ? [minor({ id: 'contact', label: 'Contact page', path: link.path })] : [];
};

async function shopifyPages({ ctx, call, adminInfo }) {
  const links = { collections: [], products: [], pages: [], blogs: [], articles: [] };
  const address = (item) => item.path || item.handle;
  const merge = (more) => {
    for (const key of Object.keys(links)) {
      for (const item of more[key]) if (!links[key].some((x) => address(x) === address(item))) links[key].push(item);
    }
  };
  merge(await call('pageLinks()'));

  let collections = [];
  if (adminInfo) {
    const usable = adminInfo.collections.filter((c) => c.productsCount.count >= 4 && !['all', 'frontpage'].includes(c.handle));
    const bySuffix = {};
    for (const c of usable.sort((a, b) => b.productsCount.count - a.productsCount.count)) bySuffix[c.templateSuffix || ''] ??= c;
    collections = Object.values(bySuffix).slice(0, 2).map((c) => ({ handle: c.handle, title: c.title, suffix: c.templateSuffix || '' }));
  }
  for (const c of links.collections) {
    if (collections.length >= 2) break;
    if (collections.some((x) => x.handle === c.handle)) continue;
    await ctx.goto(`/collections/${c.handle}`);
    const here = await call('pageLinks()');
    merge(here);
    if (here.products.length >= 4) collections.push({ handle: c.handle, title: c.text || c.handle });
  }
  say(`collections: ${collections.map((c) => `${c.handle}${c.suffix ? ` (${c.suffix})` : ''}`).join(', ') || 'none found'}`);

  const products = adminInfo ? productPerTemplate(adminInfo.products) : links.products.slice(0, 2).map((p) => ({ handle: p.handle, title: p.text }));
  if (!products.length) throw new Error('no products found on the storefront; write the settings by hand from references/settings.md');

  if (!links.articles.length && links.blogs.length) {
    await ctx.goto(`/blogs/${links.blogs[0].handle}`);
    merge(await call('pageLinks()'));
  }
  const page = links.pages.find((p) => /contact/.test(p.handle)) || links.pages[0];
  const article = links.articles[0];
  return {
    titles: [...links.products.map((p) => p.text), ...(adminInfo?.products || []).map((p) => p.title)],
    product: { path: `/products/${products[0].handle}` },
    cart: { product: `/products/${products[0].handle}` },
    pages: [
      ...collections.map((c, i) => listing(i, { id: `collection-${slug(c.handle)}`, label: `Collection: ${tidy(c.title, c.handle)}`, path: `/collections/${c.handle}` })),
      ...products.map((p, i) => product(i, {
        id: `product-${slug(p.suffix === undefined ? p.handle : p.suffix || 'default')}`,
        label: `Product${p.suffix === undefined ? '' : ` (${p.suffix || 'default'} template)`}: ${tidy(p.title, p.handle)}`,
        path: `/products/${p.handle}`,
      })),
      ...(page ? [minor({ id: 'page', label: `Page: ${tidy(page.text, page.handle)}`, path: `/pages/${page.handle}` })] : []),
      ...(article ? [minor({ id: 'article', label: `Article: ${tidy(article.text, article.path)}`, path: article.path })] : []),
    ],
  };
}

function productPerTemplate(all) {
  const groups = {};
  for (const p of all) {
    if (p.isGiftCard || !p.onlineStoreUrl) continue;
    (groups[p.templateSuffix || ''] ??= []).push(p);
  }
  const values = (p) => p.options.reduce((n, o) => n + o.values.length, 0);
  const ranked = Object.entries(groups).sort((a, b) => (b[0] === '') - (a[0] === '') || b[1].length - a[1].length);
  const shared = ranked.filter(([suffix, list]) => suffix === '' || list.length > 1);
  const solo = ranked.filter(([suffix, list]) => suffix !== '' && list.length === 1);
  say(`product templates in use: ${shared.map(([s, l]) => `${s || 'default'} (${l.length})`).join(', ') || 'none shared'}`
    + `${solo.length ? `; ${solo.length} products each have a template of their own (check the repo for which share a layout)` : ''}`);
  return [...shared, ...solo.sort((a, b) => values(b[1][0]) - values(a[1][0]))].slice(0, 3).map(([suffix, list]) => {
    const p = list.sort((a, b) => values(b) - values(a))[0];
    return { handle: p.handle, title: p.title, suffix };
  });
}

async function magentoPages({ ctx, call, inSite }) {
  const links = inSite(await call('siteLinks()'));
  const categories = [];
  const listed = [];
  const within = (child, parent) => child.startsWith(`${parent.replace(/(\.html|\/)$/, '')}/`);
  for (const link of links.filter((l) => l.where === 'header').slice(0, 30)) {
    if (categories.length >= 2) break;
    if (categories.some((c) => within(link.path, c.path))) continue;
    await ctx.goto(link.path);
    const here = await call('magentoPage()');
    if (here.kind !== 'category') continue;
    const fresh = inSite(here.products).filter((p) => !listed.some((x) => x.path === p.path));
    listed.push(...fresh.map((p, i) => ({ ...p, i })));
    categories.push({ ...link, title: here.title || link.text, count: here.products.length });
  }
  say(`categories: ${categories.map((c) => `${c.path} (${plural(c.count, 'product')})`).join(', ') || 'none found in the header'}`);

  const byType = {};
  for (const p of [...listed].sort((a, b) => a.i - b.i).slice(0, 14)) {
    if (Object.keys(byType).length >= 3) break;
    await ctx.goto(p.path);
    const here = await call('magentoPage()');
    if (here.kind === 'product' && here.type) byType[here.type] ??= { path: p.path, title: here.title };
  }
  const types = Object.entries(byType).sort(([a], [b]) => (b === 'configurable') - (a === 'configurable'));
  say(`product types found: ${types.map(([t, p]) => `${t} (${p.path})`).join(', ') || 'none'}`);
  const cartProduct = byType.simple || byType.configurable;
  if (!cartProduct) say('no simple or configurable product found, so there is no cart step; add one with a product path');

  const content = links.find((l) => l.where === 'footer' && !/contact/.test(l.path));
  return {
    titles: listed.map((p) => p.text),
    product: types[0]?.[1],
    cart: cartProduct && { product: cartProduct.path },
    pages: [
      ...categories.map((c, i) => listing(i, { id: `category-${slug(c.path)}`, label: `Category: ${tidy(c.title, c.path)}`, path: c.path })),
      ...types.map(([type, p], i) => product(i, { id: `product-${slug(type)}`, label: `Product (${type}): ${tidy(p.title, p.path)}`, path: p.path })),
      ...contactPage(links),
      ...(content ? [minor({ id: 'content', label: `Page: ${tidy(content.text, content.path)}`, path: content.path })] : []),
      { id: 'login', label: 'Sign-in page', path: '/customer/account/login/', maxTiles: 4 },
    ],
  };
}

async function sitePages({ ctx, call, inSite, keep }) {
  const links = inSite(await call('siteLinks()'));
  const perFolder = {};
  const chosen = links.filter((l) => l.text && !/contact/.test(l.path))
    .sort((a, b) => (b.where === 'header') - (a.where === 'header'))
    .filter((l) => {
      const folder = path.posix.dirname(l.path);
      perFolder[folder] = (perFolder[folder] || 0) + 1;
      return folder === '/' || perFolder[folder] <= 2;
    })
    .slice(0, 5);
  let withCart;
  for (const link of chosen) {
    await ctx.goto(link.path);
    const addToCart = await call('findAddToCart()');
    if (!addToCart) continue;
    keep('addToCart', addToCart);
    withCart = link;
    break;
  }
  const contact = contactPage(links);
  say(`pages: ${[...chosen, ...contact].map((l) => l.path).join(', ') || 'none found in the header'}`);
  if (withCart) say(`${withCart.path} has an add to cart button; add "paths": { "cart": "/..." } and a cart step to test the cart`);
  return {
    titles: links.map((l) => l.text),
    product: withCart,
    pages: [...chosen.map((l, i) => listing(i, { id: slug(l.path), label: tidy(l.text, l.path), path: l.path })), ...contact],
  };
}
