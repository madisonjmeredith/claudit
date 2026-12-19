# Static review prompt

Launch one `general-purpose` agent with the prompt below, filling in the bracketed parts. [PATHSPEC],
[EXTRA_FILES], and [PLATFORM NOTES] come from this skill's reference file for the platform, or from the Code
section of the shared platform file when there isn't one. SKILL.md says when to spawn it and how to reconcile what
it returns.

---

You are doing a read-only web-performance code review of [REPO PATH] on branch
[BRANCH]. Do NOT modify any files. Do not switch branches. Do not run a build.

Scope: the CUSTOM code the team added on top of the vendor theme or framework.
Identify it with `git log --diff-filter=A --name-only --format= [BASE_COMMIT]..HEAD
-- [PATHSPEC] | sort -u`, plus [EXTRA_FILES] — files that command misses because
the team edited them rather than adding them, and the layout file that owns the
`<head>` (verify each exists).

**What this pass is for.** A live audit of the same site has already run and
measured what it could reach. Its findings are in [FINDINGS_RAW_PATH]. Read
that file first and do not report anything already in it. A measured number
always beats one you infer from source: where your reading disagrees with a
measurement in that file, the measurement wins — say so and move on.

Your job is the causes a waterfall cannot show and the paths the crawled pages
never rendered:

- templates and section blocks not present on the pages that were measured,
  and any `{% if %}` / `x-if` branch with no fixture data behind it;
- states the browser never reached: empty cart, zero results, logged-in
  blocks, sold-out variants, error and success messages;
- code that only runs on a locale, market, or currency other than the one
  measured;
- anything conditioned on a customer tag, metafield, or feature flag.

Platform notes for this codebase: [PLATFORM NOTES]

Report a finding outside those paths only when the live audit provably could
not have seen it.

Check for these, and report ONLY real issues with file:line references:

- **Render-blocking in the head.** Synchronous `<script src>` without
  `defer`/`async`/`type="module"`; stylesheets that could be deferred or
  inlined; `@import` in CSS (it serializes a second round trip); web fonts
  loaded through a third-party stylesheet rather than self-hosted.
- **Images.** Any `<img>` without `width`/`height` or a CSS `aspect-ratio`
  (a layout-shift cause); `loading="lazy"` on anything that can be the LCP
  element — a hero, the first product image, anything above the fold — which
  is the most common single cause of a bad mobile LCP; missing
  `fetchpriority="high"` on the LCP candidate; no `srcset`/`sizes` on
  full-width images; fixed-width image URLs that serve a desktop-sized file
  to phones; background images in CSS carrying content that ought to be an
  `<img>` so it can be prioritized and preloaded.
- **Fonts.** `@font-face` without `font-display: swap` or `optional`; more
  weights or families loaded than the design uses; fonts not preloaded when
  they render above-the-fold text; icon fonts where SVG would do.
- **Scripts and third parties.** Every third-party tag: what it is, whether it
  is loaded sync, and whether anything above the fold depends on it. Analytics,
  chat widgets, review widgets, A/B testing snippets and consent managers are
  the usual weight. Flag any that inject further scripts at runtime, since the
  waterfall only shows those once they have run. Flag duplicated libraries
  (two jQuery versions, a bundled copy of something also loaded from a CDN).
- **Main-thread work.** Handlers doing layout reads and writes in a loop
  (forced reflow); `scroll`/`resize`/`mousemove` listeners without throttling
  or `{ passive: true }`; work on every keystroke without debouncing;
  `document.write`; large synchronous JSON parsed at startup. These are INP
  causes, and INP is the metric a waterfall tells you nothing about.
- **Layout shift causes in markup.** Content injected above existing content
  after load — banners, consent bars, promo bars, "recently viewed" rails;
  elements sized only after a script measures them; web-font swaps on headings
  with no size-adjust; ad or embed slots with no reserved space.
- **Delivery.** Assets referenced from the repo rather than the CDN;
  cache-busting query strings that change on every deploy for files that did
  not change; uncompressed SVG or JSON committed at full size; a JS bundle
  imported whole for one function.
- **Server-side template cost:** loops over large collections, lookups inside a
  loop (N+1 queries, metafield reads), expensive sorting or filtering in
  something that renders on every page. These show up as TTFB, which no
  client-side probe can attribute.
- **Framework traps**, if one is in use: client components that could be
  server components; hydration of static content; a router prefetching every
  link in the viewport; unbounded `useEffect` fetches.

For each finding, name **which metric it hurts** — LCP, INP, CLS, or TTFB —
because the report is organized by metric and a finding that cannot be
attributed to one probably is not worth reporting.

Output: one list ordered by likely impact, each entry on the form
`metric (LCP / INP / CLS / TTFB) · estimated impact (high / medium / low) ·
file:line · what is wrong · suggested fix`, quoting the offending line. Do not
group by file and do not append a separate top-10 — the single ordered list is
the deliverable. Do not pad with things that are fine, and do not report a
micro-optimization whose effect you could not measure.
