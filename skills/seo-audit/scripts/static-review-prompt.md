# Static review prompt

Launch one `general-purpose` agent with the prompt below, filling in the bracketed parts. [PATHSPEC],
[EXTRA_FILES], and [PLATFORM NOTES] come from this skill's reference file for the platform, or from the Code
section of the shared platform file when there isn't one. SKILL.md says when to spawn it and how to reconcile what
it returns.

---

You are doing a read-only SEO code review of [REPO PATH] on branch [BRANCH]. Do NOT modify any files. Do not
switch branches. Do not run a build.

Scope: the files under `[PATHSPEC]`, plus [EXTRA_FILES]. The whole theme or app is in scope, vendor code
included, because the team ships and can change all of it; but only the code that decides what a search engine
reads matters here.

Read [FINDINGS_RAW_PATH] first. It holds what the live crawl and the rendered pages already measured, with the
numbers. Don't repeat those findings. Where one of them came from the code, add the file and line that
produce it, marked "source for:" plus the finding. Your main job is what the crawl could not see:

- templates and branches that no crawled page exercised: paginated and filtered listings, search results, the
  404 page, empty collections or categories, sold-out or unavailable products, alternate templates;
- content gated on a login, a customer tag, a metafield, an app, or a market, and what a logged-out visitor
  (or a search engine) gets instead;
- settings that change head tags per page type, and the default a merchant gets when they leave a field empty.

Platform notes for this codebase: [PLATFORM NOTES]

Check:

- **Titles and descriptions.** Where they come from, what the fallback is when the merchant leaves them empty,
  whether pagination or filters change them, and anything appended that makes them long or repetitive.
- **Canonicals.** Every page type's canonical, including paginated, filtered, and sorted listings, variants,
  and search. A canonical that points at a URL that redirects, 404s, or carries a query string.
- **Robots.** Every `noindex` in the code and the condition that triggers it, including an app's; whether the
  platform's "hide from search" setting is honored; what robots.txt the site serves and where it comes from.
- **Internal links.** Links built from a context that produces a non-canonical URL (a product URL inside a
  collection, a tracking parameter, http://, a hardcoded old domain or path).
- **Structured data.** Every block and its type, where it's missing for a page type that should carry it
  (organization and site name on the home page, breadcrumbs, articles, products), values that can come out
  empty or invalid (a price of 0, an availability that ignores stock, a SKU or GTIN with spaces), and microdata
  that duplicates or contradicts JSON-LD.
- **Headings.** What produces each page type's H1: none, one, or more than one, including copies inside
  `<template>` or hidden duplicates for other viewports.
- **Share previews.** og:* and twitter:* tags: names, protocols, fallbacks when an image is missing.
- **Rendering.** Content or head tags that only appear after JavaScript runs, and anything that differs
  between the server HTML and the rendered page.

Output: one list ordered by impact on search, each entry in the form `section (missing / wrong page / results /
structure) · priority (high / medium / low) · file:line · what is wrong · suggested fix`, quoting the offending
line. Do not group by file, do not append a separate summary, and do not pad the list with things that are
fine. If something can only be confirmed on the live site, say what to check and where.
