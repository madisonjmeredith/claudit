# Shopify

What every audit needs to know about a Shopify store. A fact about one store goes in that store repo's
`CLAUDE.md`, not here.

## Recognize it

- The probes' `platform` list carries `Shopify` and `theme <id> <role>`, with the theme's name.
- In the repo: `layout/theme.liquid`, `sections/`, `snippets/`, `templates/*.json`, and
  `config/settings_schema.json`, whose `theme_info` names the base theme and version.

## Audit the right build

- **The live theme has `role` `main`.** Confirm it on the first probe, every time.
- A `preview_theme_id` cookie from development work puts the browser on an unpublished theme. Loading
  `/?preview_theme_id=` (empty) clears it. Tell the user, since it's their preview.
- The staff bar at the bottom of the page isn't a preview bar. It shows on the live theme for anyone signed in
  to the admin. The role decides.
- To audit an unpublished theme on purpose, open the URL with `?preview_theme_id=<id>` once. The cookie lasts
  for the session.

## Access

Public. A password-protected development store asks for the storefront password once; the user enters it.

## Pages to audit

Home, a product (and one on each alternate template), a collection (each alternate template), the cart page and
the cart drawer, search results, the blog, an article, a content page on each page template, a page with a
form, the login page, and the 404 page.

## Scope

- Hosted checkout, the order status page, and Shopify's new customer accounts are out of the theme's reach. Say
  so in the report.
- App blocks and app embeds (reviews, subscriptions, email capture) draw markup the theme can't edit. The app's
  settings are ours to change; its markup is "Not ours to fix."
- Text, SEO fields, and alt text typed in the admin are ours.

## Code

- Custom code lives in `sections snippets assets templates layout`, plus `blocks` and `config`.
- Settings and blocks added to a stock section are edits, not new files, so a search for added files misses
  them.
- `config/settings_data.json` lists app embeds under `current.blocks`, with a `shopify://apps/...` type.

## Fix phase

- Theme code ships through the project's own theme workflow. The theme editor writes to the same JSON
  templates and `settings_data.json` that deploy with the theme, so pull the live theme first.
- Strings live in `locales/*.json`. A locale edit can set off `MatchingTranslations` errors in every other
  locale, and hardcoded English is often the project's own convention, so check before adding keys.
- Some vendor files use CRLF line endings. A text-mode rewrite normalizes them and turns a one-line change into
  thousands; check `git show HEAD:<file> | grep -c $'\r'` before committing.
- Compare `shopify theme check` counts with the baseline, since vendor themes rarely start at zero.

## Report

- Build label: "Theme," with the theme's name.
- "Not ours to fix": app markup, by vendor, and the hosted checkout.
