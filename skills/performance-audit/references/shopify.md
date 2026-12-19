# Shopify, for the performance audit

What only this audit needs. The shared Shopify file covers recognizing the platform, the live build, the pages, the
scope, and the fix phase.

## Probe settings

`OWN_HOSTS` already counts Shopify's CDN as the site's own. Add the apps you find in `origins` to `IGNORE`.

## Usual causes

- **The preview bar and its scripts** skew every number. Confirm the theme's `role` is `main` before measuring.
- **App embeds** load on every page unless their settings say otherwise. `config/settings_data.json` lists them.
- **The first section's image.** `section.index` is how a theme knows not to lazy-load it. A section that ignores it
  lazy-loads the LCP image.
- **Liquid that runs everywhere.** Loops over a large collection, `all_products`, and metafields read inside a loop in
  the header or the cart drawer show up as a slow server on every page.
- **Image formats aren't a finding.** Shopify's CDN sends WebP or AVIF whatever the address says.

## Static review

- Pathspec: `sections snippets assets templates layout`, plus `blocks` where the theme has them.
- `EXTRA_FILES`: `layout/theme.liquid`, and custom settings and blocks added to stock sections.
- Platform notes for the subagent: `image_tag` with no `widths` or `sizes`; `loading` set without `section.index`;
  scripts in `layout/theme.liquid` with no `defer`; JSON printed into the page for every variant or product; sections
  that render hidden copies for other screen sizes.
