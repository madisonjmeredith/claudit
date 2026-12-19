---
name: seo-audit
description: Run a technical and on-page SEO audit of a live site (a crawl that reads the server's HTML the way a search engine does, rich results, redirects, the Wayback Machine, a launch pass after a redesign, and a code review) and publish a prioritized report, plus a fix plan on request.
argument-hint: "[url] [launch date] [branch] [client logo]"
user-invocable: true
disable-model-invocation: true
---

# SEO audit (technical and on-page)

The deliverable is a **report in plain language for the person who owns the site, published as a page**. URLs by
the dozen, file references, and script output stay in working notes, alongside an optional fix plan.

Read these first:

- the repo's `CLAUDE.md`, for the project's own traps
- `${CLAUDE_PLUGIN_ROOT}/shared/browser.md`, before the first browser pass
- `${CLAUDE_PLUGIN_ROOT}/shared/report.md`, before writing the report

**The governing rule: the report claims only what was measured.** A crawl sees what a search engine is
given: the status, the server HTML, the links, the canonicals, the structured data. The store's own
analytics says which pages people reach from search. Neither says what Google did with a page, so
without Search Console the report never claims what is indexed, how anything ranks, or what a problem
cost in traffic or revenue. Three corollaries:

- **A failed request isn't a clean result.** The scripts print ERROR, not OK, and exit 3. An ERROR
  section is unknown and says so in the report.
- **"Last captured live" is a floor, not a date of death.** The Wayback Machine proves an old address
  worked at least until its last capture; it can't say when it stopped.
- **Lighthouse's SEO score is ten presence checks.** A title exists, a description exists, the
  canonical is valid. A 100 means the floor is intact. When the client quotes it, How we checked
  confirms it in one line and says what it covers; it is never a headline.

Scope is what a development team can fix: crawling, indexing, addresses, redirects, head tags,
structured data, headings, and links. Keyword research, content strategy, and backlinks need other
tools and aren't this audit; How we checked says so.

| Pass | Establishes | Tool |
|---|---|---|
| 0. Inventory | The platform and the live build, robots.txt, the sitemaps, whether the admin is reachable, whether pass 5 applies | `crawl.mjs --inventory`, `page-probe.js` |
| 1. Search data | Which pages people reach from search, and how many visits each brought | The platform's analytics, read-only |
| 2. Crawl | Every sitemap URL and every internal link: status, redirects, canonicals, noindex, titles, descriptions, headings, structured data, share tags | `crawl.mjs` |
| 3. Templates | The server HTML against the rendered page, per page type, and Google's own verdict on the structured data | `page-probe.js`, the Rich Results Test |
| 4. Admin | The redirects, the SEO fields, the apps that write tags, the domains | Claude in Chrome, read-only |
| 5. Launch | Old addresses and old pages after a redesign or migration: what broke, and what now competes with what | `url-history.mjs`, Chrome |
| 6. Static review | Where each finding comes from in the code, and paths the crawl never reached | subagent, `static-review-prompt.md` |

Passes 0 to 2 need no browser beyond the first probe. Run the crawl, then pass 3 and pass 4 in Chrome,
then pass 5. Spawn pass 6 once `findings-raw.md` holds the crawl's findings, and collect it before
writing the report.

The scripts are in `${CLAUDE_SKILL_DIR}/scripts/`. They need Node 20 or later and nothing installed. Work in
`${user_config.audits_folder}/<client>/<YYYY-MM-DD>-seo/`, called `<audit>` below; expand a leading `~` to the
home folder.

## Inputs

- **The production URL.** Audit production; the platform file says how to confirm the live build.
- **The repo and the branch that deploys the live site**, for the static review and the fix plan.
- **The store admin.** The user signs in to it in their own Chrome. **Never type a password or a
  verification code.** When the admin asks for one mid-audit, stop and hand it to the user.
- **The launch date**, if the site was redesigned or migrated recently. It turns on pass 5.
- **The client's logo**, optional: a file or an image URL, for the report's brand bar.

Search Console and GA4 aren't used in this version. Say so in How we checked, and name what they
would add: what Google has indexed, which canonical it chose, and impressions and rankings.

**The audit changes nothing.** Read the admin; never click Save, Import, Delete, Publish, or an
export that downloads a file (a download needs the user's go-ahead). Never submit a form, add to the
cart, or sign in on the storefront. The crawl is one request at a time, two a second, and obeys
robots.txt. Write the audit's window (date, times) in `findings-raw.md`.

## Tooling, and what will bite

Beyond the core Claude in Chrome tools, load `javascript_tool, browser_batch, get_page_text, find`.

- **Server HTML and the rendered page can disagree without a finding.** Content inside `<template>`
  (a quick-view copy of the product) is in the raw HTML and not in the page. The crawl and the probe
  both leave it out; a raw count that includes it is wrong.
- **The Wayback Machine's CDX API goes down.** It answered "Temporarily Offline" twice in one
  afternoon. `url-history.mjs` retries, then prints ERROR. Rerun later rather than reporting an empty
  history.
- **Bot protection blocks plain HTTP on some sites.** `crawl.mjs` detects a challenge on the
  homepage and stops with ERROR. Then run pass 3 on each page type in Chrome, and report every
  site-wide check as not run.
- **The admin can re-verify you mid-audit.** An unusually long admin URL (a report query) sent one
  store to a "Verify your account" screen asking for an authenticator code. Stop and ask the user.
- **The admin's tables don't all behave the same.** The platform file says how to read each one.

## Platform

The method holds everywhere. Two files hold what changes:

- `${CLAUDE_PLUGIN_ROOT}/shared/platforms/<platform>.md`: recognizing it, confirming the live build, the page
  types, the scope, where the code lives, and the fix phase. There's one each for Shopify, Lightning, Magento,
  Laravel, WordPress, and HubSpot.
- `${CLAUDE_SKILL_DIR}/references/<platform>.md`: what only this audit needs, such as the robots.txt defaults and
  where the admin keeps redirects and search data. Only Shopify has one so far.

Where there's no file, run the method as written, ask the user where redirects and search data live, and treat
nothing as out of scope without checking it. Put what you learned about the platform in the final message, so it
can become a reference file.

## Pass 0: inventory

`node "${CLAUDE_SKILL_DIR}/scripts/crawl.mjs" <origin> --inventory` prints robots.txt, the sitemap index and every child
sitemap with its URL count, the homepage's status, and the platform's tells. Then open the homepage in
Chrome and paste `${CLAUDE_SKILL_DIR}/scripts/page-probe.js` once: its `platform` list confirms the live build (on
Shopify, the theme's `role` is `main`). A staff bar on the page is not a preview; the role decides.

Decide here whether pass 5 applies: a launch, migration, domain move, or URL-structure change in the
last year or so, from the user, the repo's history, or the ticket.

## Pass 1: search data

Read which pages people reach from search, from the platform's own analytics, for the last 365 days.
The platform file has the report and the query. Record the top landing pages with their visits in
`findings-raw.md`. After pass 5, go back for the dead addresses' numbers (see pass 5).

These are visits the store counted as coming from a search engine: they undercount visitors who
declined tracking, and they say nothing about pages that rank but get no clicks. In the report they
are "visits from search," credited to the platform's analytics, never "traffic from Google" or
"rankings."

## Pass 2: crawl

```sh
node "${CLAUDE_SKILL_DIR}/scripts/crawl.mjs" <origin> --out <audit> --save <scratchpad>/fx-crawl
```

It fetches every sitemap URL, then every internal link and canonical those pages point to, following
redirects one hop at a time and stopping at another site. It prints tagged lines (`·`, `OK`, `CHECK`,
`ERROR`) by section and writes `crawl.json` with every page. `--fixtures` replays a saved run with
identical output. A site of about 100 sitemap URLs takes two minutes.

Read each CHECK against its mechanism before it becomes a finding:

- **Sitemap URLs.** Blocked, broken, redirecting, noindexed, or canonicalized elsewhere: each one
  asks Google to index a page and then tells it not to. A non-page in a sitemap (a platform's agent
  file) is left out of the bar, not reported.
- **Internal links.** Links to 404s, links that redirect, `http://` links, and links to addresses
  that name another page as canonical. Find where each group comes from before writing it: the
  theme (one fix everywhere) or text typed into pages (one fix per page).
- **Titles and descriptions.** Missing, shared, too long, too short, among indexable pages only.
  Length limits are display limits: past about 60 characters a title is cut off in results, and past
  about 155 a description is. A shared description is often a platform default, not a choice.
- **Headings.** No H1, several, or only an image. Find where each comes from: the template or the page
  text.
- **Structured data.** What each page type carries, and whether product pages have what Google needs.
  Recommended properties are `·`, not findings on their own.
- **Share previews.** `http:` images and tag names nothing reads.

The **Bars** section prints the bar lines ready to paste. `crawl.json` is the source for every URL
list in `findings-raw.md`.

## Pass 3: templates

For each page type (home, a product, a collection, a content page, an article, the blog, anything the
platform file adds), `navigate`, wait five seconds, and paste `page-probe.js` in one
`javascript_tool` call. It refetches the page without cookies (logged out, on the live build) and
compares the server HTML with the rendered page: title, description, canonical, robots, H1s, JSON-LD
types, and word counts. `differs` lists what disagrees. A difference caused by your own login isn't a
finding; the note says so.

Then run **Google's Rich Results Test** on one URL per page type that carries structured data:
navigate to `https://search.google.com/test/rich-results?url=<encoded URL>`, and it starts by itself.
Wait about 30 seconds, read the result with `get_page_text`, then open each detected item to read its
issues. It's Google's own verdict on eligibility, and it catches invalid values the crawl can't (a SKU
with spaces, a price format). Record "valid," "valid with non-critical issues," or "invalid," and the
issue names.

Where a finding depends on who's looking (a login, a locked page, a wholesale price), fetch the page
with `credentials: 'omit'` from the page itself and read what a logged-out visitor gets.

## Pass 4: admin

Read-only, in the user's signed-in Chrome, per the platform file:

- **Redirects.** Every one: from, to, and whether the target is on another site. Save the internal
  ones as `from to` lines; pass 5 checks each with `--redirects`. Look up any external target's host
  (`dig +short <host>`); a dead host makes every redirect to it a dead end.
- **SEO fields and defaults.** Which pages have their own search title and description, and what the
  platform fills in when they're empty (the crawl's shared descriptions usually come from here).
- **Apps** that write tags, structured data, redirects, or locks on pages.
- **Domains.** The primary domain, and whether the others redirect to it.

## Pass 5: launch

Only after a redesign, migration, or URL change. Two questions: which old addresses stopped working,
and which old pages now compete with their replacements.

```sh
node "${CLAUDE_SKILL_DIR}/scripts/url-history.mjs" <origin> --current <audit>/crawl.json \
  --redirects <audit>/admin-redirects.txt --out <audit> --save <scratchpad>/fx-history
```

It lists every page address the Wayback Machine captured working in the last 18 months (`--since`
changes it), adds `--extra` lists (landing pages from search, an old sitemap), drops robots-blocked
paths and files, and follows each on the live site. For each address that doesn't work it prints the
last capture and a suggested target: the same handle elsewhere, or a close match on the words that
distinguish it. Suggestions go in the notes for the fix plan, never in the report. `--redirects`
addresses are checked and reported on their own and left out of the bar, since they were already
known to be old. A redirect that ends in a 404, or takes two or more hops, is a finding.

**Then weigh the dead addresses by search visits.** Query the platform's analytics for exactly those
paths (the platform file has the query) and record each one's visits over the last 365 days. That
number is what makes a dead address matter, and it's the one the report leads with. Write every dead
address to `dead-addresses.csv` in the working notes: the address, where it was found, its status,
where a redirect fails, its last capture, its search visits, and the suggested target. A month-by-month
view of the busiest ones dates when they stopped working far better than the Wayback Machine can; say
"around" the month the visits fell, since the analytics can't see the moment a page went.

**Then look for old and new versions of the same page.** A redesign often adds new pages (new
handles, sometimes a year in the handle) and leaves the old ones live, indexable, and in the sitemap,
but no longer linked. From `crawl.json`, compare pages the navigation links everywhere with pages
nothing links to, by topic. For each pair, record words, title, links in, and search visits. The old
page usually has the visits and the new page the links; that's the finding.

On Shopify, the previous theme usually stays in the theme library. Its preview shows the old version
of any template, if a before-and-after comparison is needed; clear the preview afterward (the
platform file says how).

## Pass 6: static review

Spawn one `general-purpose` subagent with `${CLAUDE_SKILL_DIR}/scripts/static-review-prompt.md`, filling in the pathspec and
platform notes from the platform file and pointing it at `findings-raw.md`. Its job is where each
finding comes from (file and line, for the fix plan) and what the crawl couldn't reach: pagination,
filters, search, the 404 page, empty and sold-out states, gated content. Where it and a live
measurement disagree, the measurement wins. A code-only finding can go in the report when the code
leaves no doubt, marked as found in the code, with "would" for what it predicts.

## Reconcile

`<audit>/findings-raw.md` holds one section per area of search, and every finding cites its source: the crawl
line, the probe, the Rich Results Test, the admin, the analytics query, the file and line. Record what
couldn't be measured and why. Every number in the report comes from here.

## The report

Follow `${CLAUDE_PLUGIN_ROOT}/shared/report.md`. The voice skill is `${user_config.voice_skill}`; when that's empty,
write by those rules alone. This section is what only this report needs.

**The report is a ranked list of fixes.** SEO has no conformance level to organize by, so each entry is one fix:
what to do, who does it, the problem it solves in the owner's words, and the number that proves the problem. One
fix often resolves several findings. A theme that honors "hide from search" takes locked products, empty
collections, and search pages out at once.

**Kinds:**

- `missing`: Missing from search. Addresses that lead nowhere, redirects that go nowhere, pages kept out or let
  in by accident.
- `wrong-page`: Wrong page in search. Duplicates, old and new versions of a page, links to addresses that aren't
  the real one.
- `results`: How it looks in results. Titles, descriptions, product details, the site's name, share previews.
- `structure`: Page structure. Headings and links inside pages.

**Rank** by what the fix does in search: addresses that lead nowhere and pages kept out by accident
first, then the wrong page in search, then how results look, then structure. Within that, more search
visits at stake ranks higher.

Lead with search visits where there are any: "310 visits from search last year, to pages that now show an
error." A problem only the code review found says so ("found in the theme's code").

**Front matter** adds `build` (the theme or build's name), `crawled` ("199 addresses"), and `search` (the search
data and its window, or "none").

### The numbers

The bars sit in "How we checked," on a fixed 0–100% scale with fixed house thresholds, so every report
of ours is comparable. Google publishes no thresholds; these are ours, and the colophon says so. Draw
only the bars that were measured, in this order, with the lines the scripts print:

| Bar | Measured by | Healthy at or above |
|---|---|---|
| Sitemap pages that load cleanly | pass 2: load directly, indexable, their own canonical | 100% |
| Old addresses that still work | pass 5: load or redirect to a working page | 95% |
| Pages with a title of their own | pass 2: indexable pages with a title no other shares | 95% |
| Pages with a description of their own | pass 2: the same, for descriptions | 90% |
| Product pages with complete product data | pass 2: what Google requires for product results | 100% |

Paste each as the script prints it: `- Label: value (healthy at N%)`. Paragraphs under the bullets become the
note.

### How we checked

Cover the site, how it was crawled and how many addresses, the page types checked in the browser, the search
data and its window, the Wayback window for a launch, and what couldn't be checked: Search Console, anything
behind a login, anything an ERROR left unknown. One line on the Lighthouse score if the client has seen it, and
one on what's out of scope.

A second H1 inside a `<template>` isn't rendered, a redirect that never fires because the old page still exists
isn't broken, and a page the store locked on purpose isn't lost. Check for each before it becomes a fix.

### Building it

```sh
node "${CLAUDE_PLUGIN_ROOT}/shared/report/build-report.mjs" <audit>/seo-audit.md <audit>/report
```

Besides what `report.md` lists, keep `crawl.json`, `url-history.json`, `dead-addresses.csv`, the admin's redirect
list, and the search-visit export.

## From report to plan

Much of the work is in the admin, which has no commit:

- **Redirects** are a list of `from → to` pairs, built from `url-history.mjs`'s suggestions and
  checked by a person, because a wrong target is worse than a 404. Import them only once the user has
  approved the list. Point chains straight at the final page, and replace redirects whose target is
  gone or on a dead host.
- **Page text and SEO fields** (links typed into pages, headings in page text, descriptions) are
  admin edits. List each with its page. Visible copy waits for the client's approval.

After each change, rerun the crawl (and `url-history.mjs` for redirects) with `--fixtures` off, and
compare the bars. A search engine takes weeks to recrawl; say so when the work ships, and never call a
ranking recovered from a crawl.
