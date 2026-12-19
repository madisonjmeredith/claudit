# Shopify, for the accessibility audit

What only this audit needs. The shared Shopify file covers recognizing the platform, the live build, the pages, the
scope, and the fix phase.

## Reading the probe

The `platform` list shows `Alpine` on most custom themes, with `attribute` in `byVia`. Dawn and other stock themes
bind through web components and `addEventListener`, which no signal sees. An empty `byVia` there means blind, not
clean.

## Probe settings

`IGNORE` already covers the preview bar, web pixels, Klaviyo, Junip, and Recharge. `POPUPS` ships with one Klaviyo modal class whose suffix is a build hash; confirm it on the site and add any other popup or consent app.

## Keyboard pass

Menu and mega-menu, search, cart drawer, mobile drawer, country and language selectors, quick view or quick add, the product media lightbox, and the filter drawer on collections.

## Static review

- Pathspec: `sections snippets assets templates`, plus `blocks` and `layout` where the theme has them.
- `EXTRA_FILES`: custom settings and blocks added to stock sections. They're edits, not additions, so the pathspec command misses them.
- Platform notes for the subagent: Liquid `{% if %}` / `{% unless %}` branches with no fixture data; content gated on a customer tag or metafield; other markets, currencies, and locales; sold-out and unavailable variants; the empty cart; customer account form errors; Alpine `x-if` / `x-show` states never triggered.

## Fix phase

- A static `aria-expanded="false"` and `aria-label` stay alongside the Alpine bindings. Before hydration the bindings
  don't exist, and axe rightly flags a button with no name.
