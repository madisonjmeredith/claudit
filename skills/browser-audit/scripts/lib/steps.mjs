async function pickOption(ctx, p) {
  const selector = p.option || ctx.config.selectors.option;
  const picked = await ctx.pickOption(selector, typeof p.pickOption === 'number' ? p.pickOption : 2);
  if (!picked.count) {
    ctx.note(`no product options matched ${selector}`);
    return;
  }
  ctx.note(`picked option "${picked.value}" (${picked.kind}, ${picked.count} choices)`);
  await ctx.sleep(1200);
  await ctx.shot(`${p.id}-option`);
  await ctx.scrollTop();
  await ctx.sleep(700);
  await ctx.shot(`${p.id}-option-top`);
}

async function page(ctx, p) {
  await ctx.goto(p.path);
  if (p.popup) await ctx.popupShot(p.id);
  if (p.waitFor && !(await ctx.waitFor(p.waitFor, (p.waitSeconds || 10) * 1000))) {
    ctx.note(`waitFor timed out: ${p.waitFor}`);
  }
  if (p.settle) await ctx.sleep(p.settle * 1000);
  await ctx.capture(p.id, { maxTiles: p.maxTiles });
  if (p.pickOption !== undefined && p.pickOption !== false) await pickOption(ctx, p);
}

async function nav(ctx, p) {
  const from = p.path || '/';
  if (!ctx.hasPage || (await ctx.path()) !== from) await ctx.goto(from);
  await ctx.settlePopup();
  await ctx.scrollTop();
  await ctx.sleep(300);
  const { desktopMenu, menuButton, menuOpen, menuExpand } = ctx.config.selectors;
  const touch = !!ctx.target.touch;

  const triggers = desktopMenu ? await ctx.all(desktopMenu) : [];
  if (triggers.length) {
    for (const [i, el] of triggers.slice(0, p.maxMenus || 3).entries()) {
      let { opened } = await ctx.open(el, { hover: !touch, minArea: 0.01 });
      if (!opened && !touch && /^(summary|button)$/i.test(await el.getTagName())) ({ opened } = await ctx.open(el, { minArea: 0.01 }));
      if (!opened) ctx.note(`menu ${i} did not open on ${touch ? 'tap' : 'hover or click'}`);
      await ctx.shot(`${p.id}-menu-${i}`);
      if (touch) await ctx.click(el).catch(() => {});
    }
    if (!touch) await ctx.unhover();
    return;
  }

  const { acted, opened } = menuButton ? await ctx.open(menuButton, { opens: menuOpen }) : { acted: false };
  if (!acted) throw new Error('no desktop menu and no visible menu button (selectors.desktopMenu, selectors.menuButton)');
  if (!opened) ctx.note('the menu did not open');
  await ctx.shot(`${p.id}-drawer`);
  if (menuExpand) {
    if (await ctx.press(menuExpand)) {
      await ctx.sleep(700);
      await ctx.shot(`${p.id}-drawer-expanded`);
    } else {
      ctx.note('no visible submenu toggle in the drawer (selectors.menuExpand)');
    }
  }
}

export async function typeSearch(ctx, query) {
  const { searchButton, searchInput } = ctx.config.selectors;
  if (searchButton && !(await ctx.visible(searchInput)) && (await ctx.press(searchButton))) {
    if (!(await ctx.waitVisible(searchInput, 3000))) {
      await ctx.press(searchButton, { script: true });
      await ctx.waitVisible(searchInput, 3000);
    }
    await ctx.sleep(300);
  }
  const typed = await ctx.retryStale(searchInput, (input) => input.sendKeys(query));
  if (typed) await ctx.sleep(2500);
  return typed;
}

async function search(ctx, p) {
  await ctx.goto(p.path || '/');
  await ctx.settlePopup();
  if (!(await typeSearch(ctx, p.query))) ctx.note('no visible search field to type in (selectors.searchButton, selectors.searchInput)');
  await ctx.shot(`${p.id}-open`);
  const { results } = ctx.config.paths;
  if (results) await ctx.goto(results.replace('{query}', encodeURIComponent(p.query)));
  else await ctx.enter();
  await ctx.capture(`${p.id}-results`, { maxTiles: p.maxTiles || 4 });
}

export async function addProduct(ctx, p) {
  const { paths, selectors } = ctx.config;
  if (paths.add) {
    let variant = p.variant;
    if (!variant) {
      await ctx.goto(p.product);
      variant = await ctx.variantId();
    }
    if (!variant) throw new Error(`no variant ID on ${p.product}; set "variant" on this step`);
    await ctx.goto(paths.add.replace('{variant}', variant));
    ctx.note(`added variant ${variant} to the cart; landed on ${await ctx.path()}`);
    return { variant };
  }

  await ctx.goto(p.product);
  await ctx.settlePopup();
  for (const selector of p.choose || []) {
    if (!(await ctx.pressWhenReady(selector))) ctx.note(`nothing to choose matched ${selector}`);
    await ctx.sleep(600);
  }
  const chosen = await ctx.chooseOptions();
  if (chosen.length) ctx.note(`chose ${chosen.join(', ')} to add the product`);
  if (!(await ctx.pressWhenReady(selectors.addToCart))) throw new Error('no usable add to cart button (selectors.addToCart)');
  if (selectors.cartOpen) await ctx.waitVisible(selectors.cartOpen, 5000);
  else await ctx.sleep(4000);
  await ctx.shot(`${p.id}-added`);
  return {};
}

export const onCartPage = async (ctx) => !!ctx.config.paths.cart && (await ctx.path()).startsWith(ctx.config.paths.cart.replace(/\/$/, ''));

async function cart(ctx, p) {
  const { cartButton, cartOpen } = ctx.config.selectors;
  const captureCart = async () => {
    if (await ctx.cartLooksEmpty()) ctx.note('the cart page says the cart is empty, so the product was not added');
    await ctx.capture(p.id, { maxTiles: p.maxTiles || 8 });
  };

  await addProduct(ctx, p);
  const captured = await onCartPage(ctx);
  if (captured) await captureCart();

  if (p.drawer !== false && cartButton) {
    await ctx.goto(p.product);
    await ctx.settlePopup();
    const { acted, opened } = await ctx.open(cartButton, { opens: cartOpen, minArea: 0.15, settle: 1200 });
    if (!acted) ctx.note('no visible cart button (selectors.cartButton)');
    else if (await onCartPage(ctx)) ctx.note('the cart button opens the cart page, not a drawer');
    else if (opened) await ctx.shot(`${p.id}-drawer`);
    else ctx.note('the cart drawer did not open');
  }

  if (captured) return;
  await ctx.goto(ctx.config.paths.cart);
  await captureCart();
}

export const STEPS = { page, nav, search, cart };
