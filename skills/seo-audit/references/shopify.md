# Shopify, for the SEO audit

What only this audit needs. The shared Shopify file covers recognizing the platform, the live build, the page
types, the scope, and the fix phase.

`page-probe.js`'s server columns are always the live theme, because it refetches without cookies. Add
`/collections` to the pages to audit, and one product locked by an app, if any are: pass 3 fetches it logged out.

## Robots and sitemaps

- **Shopify writes robots.txt** unless the theme has `templates/robots.txt.liquid`. Its current
  default blocks the admin, checkout, account, `/cart/` and `/cart.js`, sorted and multi-filtered
  collection URLs, and preview parameters. It doesn't block `/cart` or `/search`, and the theme has to
  noindex them if they shouldn't be in search.
- **Shopify writes the sitemaps**: an index with product, page, collection, and blog sitemaps, one
  URL per published resource. It also lists `sitemap_agentic_discovery.xml`, which holds `/agents.md`
  (Markdown, for AI agents). `crawl.mjs` leaves non-pages out of the bar.
- **A resource hidden with the `seo.hidden` metafield** (value `1`) is left out of the sitemaps.
  Whether it also gets a noindex depends on the theme reading the metafield; the static review
  checks. (Not yet verified on a live store.)
- **Nested product URLs.** `{{ product.url | within: collection }}` in a product card links
  `/collections/<c>/products/<p>`. The canonical still says `/products/<p>`, so the crawl reports every
  nested link as a link to a non-canonical address. The theme fix is dropping `within: collection`.

## Search data

**Analytics › Reports › Sessions by landing page**, with a ShopifyQL query in the URL's `ql`
parameter (URL-encoded). The query for visits from search over the last year:

```
FROM sessions
SHOW sessions, online_store_visitors
WHERE landing_page_path IS NOT NULL
  AND human_or_bot_session = 'human'
  AND referrer_source = 'Search'
GROUP BY landing_page_type, landing_page_path
WITH TOTALS
SINCE startOfDay(-365d) UNTIL today
ORDER BY sessions DESC
LIMIT 1000
VISUALIZE sessions TYPE list_with_dimension_values
```

Open `https://admin.shopify.com/store/<handle>/analytics/reports/sessions_by_landing_page?ql=<encoded>`
and read it with `get_page_text`. **The table shows only its top 20 rows**, whatever the row count
says, and doesn't scroll to more. For the long tail, ask for exactly the paths you need with
`AND landing_page_path IN ('/a', '/b', …)` in place of the `IS NOT NULL` line. Keep that list short:
a query URL of about 4,000 characters sent one store to a "Verify your account" screen asking for an
authenticator code, which only the user can answer. Batches of 20 paths (under 2,000 characters) ran
without it.

To date when dead addresses stopped earning visits, run the same filter with `GROUP BY month` and
`ORDER BY month ASC` (13 rows fit the 20-row table). `landing_page_type` isn't evidence either way.

`referrer_source = 'Search'` counts every search engine, not only Google.

## Admin

- **URL redirects:** `https://admin.shopify.com/store/<handle>/redirects`, 50 a page. The rows are a
  real table (`main tr`, the last two cells are from and to), and the next-page button is found by
  its `aria-label`. Loop: read the rows, click next, wait for the first row to change. Mask query
  strings and long runs before returning anything.
- **Shopify only applies a redirect when the old address would otherwise 404.** A redirect whose
  "from" still loads never fires; `url-history.mjs --redirects` reports those separately.
- **Homepage title and description:** Online Store › Preferences. Per product, collection, page, and
  article: the "Search engine listing" section. Empty fields fall back to the product's own title and
  the first part of its description, which is where shared and overlong descriptions come from.
- **Apps:** Settings › Apps. Look for apps that lock pages (EasyLockdown, Locksmith), write
  structured data or meta tags, or manage redirects, and note any that are billed or on a trial.
  `get_page_text` returns nothing on Settings pages; read them from a screenshot.
- **Domains:** Settings › Domains: the primary domain, and whether the others redirect to it. Check
  each host with curl; the page's "Invalid DNS" label can sit on a host that redirects correctly.
- **Collection descriptions:** `/collections.json?limit=250` on the storefront lists every collection's
  `body_html`.
- **Previous theme:** Online Store › Themes. Its preview (`?preview_theme_id=<id>`) shows the old
  templates for a before-and-after.

## Static review

- Pathspec: `layout sections snippets templates blocks config`.
- `EXTRA_FILES`: `locales/en.default.json` where a heading or head tag's text comes from it.
- Platform notes for the subagent: head tags in `layout/theme.liquid` and a social or meta-tags
  snippet; `within: collection` in product cards; whether `seo.hidden` is read; the `structured_data`
  filter (usually products only) and any hand-written JSON-LD or microdata; the logo wrapped in an H1
  on the index template; quick-view copies of the product inside `<template>`; pagination (Shopify
  adds no rel next or prev); `templates/robots.txt.liquid`; app snippets (EasyLockdown's are
  app-owned and must stay verbatim, but say what they do to logged-out visitors); content gated on a
  customer tag or metafield; alternate templates no crawled page uses; collections that render no
  products (empty, or emptied by a lock app's filter) yet stay indexable; `search.terms` echoed into
  the search page's H1; share-tag values printed without `| escape`.

## Launch

A redesign on Shopify keeps the URL structure: products, collections, pages, and blogs keep their
handles unless someone changed them. What breaks is content: products, pages, and articles deleted
or unpublished during the redesign, with no redirect. New page templates often come with new pages
(new handles) while the old pages stay live and unlinked.

- The Wayback Machine also returns Shopify's web-pixel sandbox paths (`/wpm@…`);
  `url-history.mjs` skips them.
- The admin's redirect list is part of the history: old redirects whose target was later deleted end
  in a 404.

## Fix phase

- **Redirects** are imported as a CSV in the admin (Redirect from, Redirect to), only after the user
  approves the list.
- **Nested links:** remove `within: collection` from the product card snippet; the canonical already
  points to the flat URL.
- **Structured data:** the `structured_data` filter covers products; Organization, WebSite, and
  BreadcrumbList are hand-written JSON-LD in the layout or a snippet. The logo comes from the theme's
  logo setting, so it isn't a hardcoded URL.
- **Share tags:** `image_url` returns a protocol-relative URL; prefix `https:`, never `http:`.
