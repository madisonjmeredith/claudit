---
name: analytics-audit
description: Audit a live site's GA4 property and Tag Manager container (settings and data health, the store's orders matched to GA4 purchases, what the pages send, consent by region, and the repo's tracking code) and publish a prioritized report, plus a fix plan on request.
argument-hint: "[url] [GA4 property] [orders export] [branch] [client logo]"
user-invocable: true
disable-model-invocation: true
---

# Analytics audit (GA4 and Google Tag Manager)

The deliverable is a **report in plain language for whoever relies on the numbers, published as a page**. IDs,
event names, and file references stay in working notes, alongside an optional fix plan.

Read these first:

- the repo's `CLAUDE.md`, for the project's own traps
- `${CLAUDE_PLUGIN_ROOT}/shared/browser.md`, before the first browser pass
- `${CLAUDE_PLUGIN_ROOT}/shared/report.md`, before writing the report

**The governing rule: what GA4 received decides; the container and the live pages explain it.**
There are three layers, plus one outside check:

- **Setup**: what the site is configured to send. That means the GTM container, and on a custom
  build also the tracking code and the settings the app stores.
- **Emission**: what actually gets sent, from the browser *and* from the server.
- **Reception**: what GA4 recorded.
- **The system of record**: the store's own orders, which settle whether sales are counted right.

Every finding is a disagreement between two of these. The report never claims a layer it didn't
observe. Three corollaries hold the audit honest:

- **A hit you didn't see isn't a hit that doesn't fire.** An ad blocker, a stored consent choice, a
  backgrounded tab, a sandboxed pixel, or a server-side sender all hide real traffic.
- **A zero in a report isn't zero events.** Thresholding, the `(other)` row, a row limit, and the
  last two days' missing data all make numbers look smaller than they are.
- **A failed request isn't a clean result.** The scripts print ERROR, not OK, and exit 3. An ERROR
  section is unknown and says so in the report.

| Pass | Establishes | Tool |
|---|---|---|
| 0. Inventory | Which containers, measurement IDs, and tools the site loads, and whether our login can read them | `inventory-probe.js`, the DevTools network log, `ga4-property.mjs --find` |
| 1. Property | GA4's settings and the health of the data it received | `ga4-property.mjs` |
| 1b. Orders | Whether each sale reached GA4 exactly once, by sales channel | `order-reconcile.mjs` |
| 2. Container | What GTM is set up to send, and what it carries that it shouldn't | `gtm-container.mjs` |
| 3. Live hits | What the pages actually send, per vendor, including sandboxed pixels | DevTools MCP network log, `inventory-probe.js` |
| 4. Consent | What's sent before a visitor chooses, in a region that requires a choice | `geo-override.js` in a fresh DevTools context |
| 5. Static review | Where each finding comes from in the code, and paths the live pass never reached | subagent, `static-review-prompt.md` |

Passes 0 through 2 need no browser beyond the first inventory and run in seconds. Spawn pass 5
once pass 2's output is in `findings-raw.md`, run passes 3 and 4 while it works, and collect it
before writing the report.

The scripts are in `${CLAUDE_SKILL_DIR}/scripts/`. They need Node 20 or later and nothing installed. Work in
`${user_config.audits_folder}/<client>/<YYYY-MM-DD>-analytics/`, called `<audit>` below; expand a leading `~` to
the home folder.

## Inputs

- **The production URL.** Audit production. The platform file says how to confirm it's the live
  build rather than a preview.
- **The GA4 property**, if the client knows it. Otherwise pass 0 finds it from the measurement ID
  the page loads.
- **An order export** covering the data window, for pass 1b. Ask for it at the start: it's the one
  input only the client or the platform admin can supply. The platform file says how to export it.
  It is customer data, so it's read where it sits, only totals and order numbers are printed, and the
  user is told to delete it when the audit is done.
- **The repo and the branch that deploys the live site**, for the static review.
- **The client's logo**, optional: a file or an image URL, for the report's brand bar.

Production is live, and the audit adds to the data it's auditing. Keep journeys short. **Never place
an order, and never submit a lead or sign-up form**: both create real conversions that also feed ad
platforms. Add one item to the cart, load checkout to its first step, and remove the item. Write the
audit's browsing window (date, times, pages) in `findings-raw.md` so the client can discount it.

## Access

The scripts use Google's APIs with **read-only scopes** on the auditor's own Google login, through Application
Default Credentials. Read-only makes "the audit changes nothing" structural, not a promise. One-time setup, per
person, which `/claudit:setup` walks through:

```sh
gcloud auth application-default login --client-id-file="${user_config.google_client_file}" --scopes=https://www.googleapis.com/auth/cloud-platform,https://www.googleapis.com/auth/analytics.readonly,https://www.googleapis.com/auth/tagmanager.readonly
```

The user runs it themselves, since it opens a Google sign-in; suggest `! <command>`. Write out a leading `~` in the
file's path. gcloud's built-in client is refused for these scopes ("This app is blocked"), which is why the
command names the team's own. The audit sees only what the login can see: a missing property or container needs
Viewer access in GA4 and Read access in GTM, granted to the auditor. Read-only access can't read GA4's change
history; don't promise it.

## Tooling, and what will bite

**Two browsers, because neither sees everything.** Beyond the core Claude in Chrome tools, load `javascript_tool,
browser_batch`. Load the DevTools MCP's `new_page, navigate_page, list_network_requests, get_network_request,
evaluate_script, take_screenshot, close_page` in the same `ToolSearch`.

| | Claude in Chrome (the user's profile) | DevTools MCP, `isolatedContext` |
|---|---|---|
| Use it for | The page's own state (`inventory-probe.js`), first-party endpoints | Everything that leaves the page, consent scenarios |
| Network log | `read_network_requests` catches one or two requests per load. Don't use it. | `list_network_requests` catches all of them, sandboxed pixels included |
| Bot protection | Passes | Passes Cloudflare's challenge, then Cloudflare may 403 the store's own endpoints (`cart.json`, GraphQL, a tracking app's collector) |
| Tab | Usually hidden, so timers throttle | Visible |
| Cookies | The user's: stale preview themes, stored consent | Clean per context |

- **In a hidden tab, read after 30 seconds.** Chrome throttles a background tab's timers: on one
  store the data layer event that fires GA4 arrived 28 seconds after load. The probe warns when it's
  read too early. Never write "GA4 doesn't fire on this page" off an early read.
- **The DevTools log holds identifiers** (client IDs, hashed emails). Summarize it; never paste raw
  URLs into notes or the report.
- For ad-hoc shell work in zsh: `path` is tied to `PATH`, `$var:r…` is a modifier (use `${var}`),
  `set -- $x` doesn't split words, and a word starting with `=` is expanded. The scripts run under
  Node and aren't affected.
- **Test consent only in fresh isolated contexts.** The user's profile keeps choices from earlier visits.
  `inventory-probe.js` returns first-party statuses, for checking a 403 the DevTools browser got.

## Platform

The method holds everywhere. Two files hold what changes:

- `${CLAUDE_PLUGIN_ROOT}/shared/platforms/<platform>.md`: recognizing it, confirming the live build, the page
  types, the scope, where the code lives, and the fix phase. There's one each for Shopify, Lightning, Magento,
  Laravel, WordPress, and HubSpot.
- `${CLAUDE_SKILL_DIR}/references/<platform>.md`: how tracking gets onto the site, the order export's columns, and
  the static review's pathspec. Shopify and Lightning have one so far.

Where there's no file, run the method as written and ask the user how tracking is installed and how to export
orders. Put what you learned about the platform in the final message, so it can become a reference file.

## Pass 0: inventory

1. In Claude in Chrome, open the homepage, wait, and paste `${CLAUDE_SKILL_DIR}/scripts/inventory-probe.js` into one
   `javascript_tool` call. Read `platform` first and confirm the live build. Then note `tagIds`,
   `vendorGlobals`, `scriptHosts`, `pixelSandboxes`, the data layer's events, and the consent
   state.
2. In the DevTools MCP, `new_page` in a fresh `isolatedContext` and read `list_network_requests`
   (types `fetch, xhr, ping, image, other, script`). List every vendor that received data, with
   GA4's `tid` and `en` parameters. This is the view that includes sandboxed pixels.
3. For each GA4 measurement ID, run `node "${CLAUDE_SKILL_DIR}/scripts/ga4-property.mjs" --find G-…`. For each GTM ID,
   run `node "${CLAUDE_SKILL_DIR}/scripts/gtm-container.mjs" GTM-…`.

Record in `findings-raw.md` which IDs load, which our login can read, and which it can't. A
container the site loads that we can't read, or one we can read that no page loads, is a finding in
its own right.

## Pass 1: property

`node "${CLAUDE_SKILL_DIR}/scripts/ga4-property.mjs" <property-id> [--host example.com]` reads the settings and 28
complete days ending two days ago (`--start`/`--end` to change it). Every line is `·` information,
`OK`, `CHECK` for a person to judge, or `ERROR`. Read every CHECK against its mechanism before it
becomes a finding:

- **Pixel-sandbox pages**: events whose page is a Shopify Customer Events sandbox URL. The line
  names the pixel ID and the share of each event affected. Checkout events at 100% mean the checkout
  pixel doesn't set the page. `session_start` and `first_visit` there mean it's splitting visits.
- **Personal data and access tokens in page URLs**: the script flags emails under any parameter,
  PII-named parameters only when the value isn't an ID, and token parameters. Confirm what a
  parameter is before calling it personal data; on one store `address=` was always a 9-digit ID.
- **Referrals**: self-referrals, payment providers, and admin or preview tools are separate lines,
  and each has a different fix.
- **Hostnames, Unassigned, landing page (not set), duplicate transaction IDs, tracking gaps, event
  naming, and overlap with enhanced measurement**: each line says what it counted.
- **"numbers above are incomplete"** follows any report that was thresholded, lost rows to
  `(other)`, was sampled, or hit its row limit. Report the number as a floor, or don't report it.

Session totals don't add up across reports (a session touching two hostnames counts under both),
so a share is only ever computed within one report. The script does this; don't redo it by hand
across two lines.

## Pass 1b: orders

`node "${CLAUDE_SKILL_DIR}/scripts/order-reconcile.mjs" <property-id> <export.csv> --start … --end …` matches GA4's
transaction IDs to the export, one order at a time, and breaks the result down by sales channel.
Match the window to the export exactly. Read it for three things:

- **The website channels' share.** Well under 100% is normal for browser tracking (ad blockers,
  declined consent). Near 100% means purchases are sent from the server, so pass 3 shouldn't expect a
  purchase hit from the thank-you page. Over 100% means double counting.
- **Channels that never touch the website** (subscription renewals, marketplaces, admin orders).
  GA4 shouldn't have them. When it does, they inflate website revenue and whatever channel they're
  credited to.
- **The revenue basis**: which store total GA4's revenue equals, order by order. It's a fact to
  state, and the client decides whether it's the right one.

**Never judge on a single ratio.** GA4's purchases against all orders, or against website orders
alone, point wrong in both directions; only the per-order, per-channel match is evidence.

## Pass 2: container

`node "${CLAUDE_SKILL_DIR}/scripts/gtm-container.mjs" GTM-…` reads the live version through the API. `--published`
parses the public `gtm.js` when the login can't read the container: no names, but the tag types,
IDs, consent requirements, Custom HTML hosts, and timers are all there. `--export file.json` reads
a container exported from the GTM interface.

Read the GA4 destinations (more than one ID is a finding), Universal Analytics leftovers, paused
tags, GA4 events sent twice on one trigger, the consent settings on non-Google tags (a tag whose job is to pass the consent choice along
is meant to run without it), Custom HTML
(each one runs arbitrary script, and its hosts are listed), triggers and variables nothing uses,
timers, unpublished workspace changes, and versions saved but never published. Compare the GA4
events the container sends against the events pass 1 received: an event the container sends that
GA4 never received, or the reverse, is a gap between setup and reception.

## Pass 3: live hits

In a fresh DevTools `isolatedContext`, walk the page types the platform file lists and the journey:
a product, add to cart, the cart, checkout's first step, remove the item. After each step, read
`list_network_requests` and write down, per vendor, what was sent and on which step. A GA4 hit's
event name is `en` in the URL. Several events batched into one POST put theirs in the body, so read
it with `get_network_request` when `en` is missing.

Check against the other layers: each GA4 event the container sends fires once, where it should; no
second GA4 ID or second copy of a vendor appears; single-page apps send one page view per route
change. For endpoints the DevTools profile got a 403 from, re-read `inventory-probe.js`'s
`firstPartyStatuses` in Claude in Chrome.

## Pass 4: consent

Consent is tested in fresh isolated contexts only. One context per scenario, no interaction:

1. **The auditor's own region**: load the homepage and read what was sent.
2. **A region that requires a choice**: copy `${CLAUDE_SKILL_DIR}/scripts/geo-override.js` to the scratchpad, set its `REGION` (California, or an
   EU country), and pass the copy as `initScript` to `navigate_page`. Confirm `window.__geoFaked` is
   above zero and that the page's consent default came out denied. The override only covers consent
   tools whose location endpoint it knows; add an endpoint once it's verified. If the page's consent
   default doesn't change, say the scenario couldn't be simulated.

**A consent tool can decide twice, and the two can disagree.** One decision is the consent default
the page pushes to Google; the other is the tool's own script blocker, run by rules set in the
vendor's dashboard. On one store the default denied everything in California while the blocker
released its "performance" scripts. Judge by what was sent, never by what either setting says.

Record which vendors sent data before any choice in the strict region. Tags in the container that
wait are working; anything that sends anyway is a finding, and it's usually installed outside the
container. Take a screenshot so the report can say accurately whether a consent banner was showing.
**The report states what fires against the site's own consent settings and makes no legal claim.**
Whether a law requires consent is the client's counsel's call, and those fixes are owned by
`client · legal`.

## Pass 5: static review

Spawn one `general-purpose` subagent with `${CLAUDE_SKILL_DIR}/scripts/static-review-prompt.md`, filling in the repo,
the live branch, the platform file's pathspec and notes, and the path to `findings-raw.md`. Its job
is to trace findings to file and line, and to find tracking on paths the live pass didn't reach.
Where it and a measurement disagree, the measurement wins. Its traces go into `findings-raw.md` for
the plan. A problem it finds on a path the live passes never reached (a page template nobody
visited, a failure branch) can go in the report when the code leaves no doubt, marked as found in
the code rather than measured.

## Reconcile

Before the report, build one table in `findings-raw.md`, with a row per event: every event the
container sends, the site emits, GA4 received, or the client marks as a key event. Its columns are
setup, emission (browser or server), reception, and key event. Add one row per vendor for consent.
Every empty or disagreeing cell is a finding candidate, and every finding in the report cites the
cells it came from.

## The report

Follow `${CLAUDE_PLUGIN_ROOT}/shared/report.md`. The voice skill is `${user_config.voice_skill}`; when that's empty,
write by those rules alone. This section is what only this report needs.

**The reader relies on the numbers:** the owner, the marketing lead, the agency running the ads. No event names,
parameter names, IDs, tag names, or settings keys. The one exception is a GA4 term they see in their own reports,
in asterisks so it becomes a chip: *key event*, *Unassigned*, *Direct*, *Referral*, *Consent Mode*, *enhanced
measurement*, *data redaction*, *custom pixel*. It connects the plain-language problem to the screen they'll check
it on.

**The report is a ranked list of fixes.** Each entry says what to do, who does it, what's wrong, the number that
proves it, and what it does to their reports. Prefer a number they can check in their own GA4 ("every one of 1,250
checkout starts") over an internal one.

**Kinds**, named for what's happening and never for the setting:

- `sales`: Whether sales are counted once. Sales from outside the website, counted twice, or never arriving.
- `pages`: Whether it records the right pages. Checkout recorded on the wrong page, visits split in two, pages
  from other sites.
- `sources`: Whether it knows where visitors came from. Visits credited to the wrong source, staff counted as
  visitors.
- `privacy`: What's sent that shouldn't be. Personal details sent to Google, access links in page addresses.
- `consent`: Whether it waits for permission. Tools that don't wait for a choice.
- `setup`: How it's set up. Old and unused tracking, the same thing counted twice, settings worth changing.

**Rank** by what the fix does to the numbers people decide with: personal data and consent first (Google's terms
and the client's own settings), then sales, then pages and sources, then setup.

A fix only the code review supports says so ("Found in the theme's code; we didn't visit those pages") and uses
"would" for what it predicts. What GA4's revenue includes is a fact to state, and whether it's the right basis is
a question for Your decisions.

**Front matter** adds `property` and `container` (their names, not their IDs) and `data` (the window).

### The numbers

Bars on a fixed 0–100% scale with fixed house thresholds, so every report of ours is comparable. Google publishes
no thresholds for data quality; these are ours, and the colophon says so. Draw only the bars that were measured,
in this order:

| Bar | Measured by | Healthy at or above |
|---|---|---|
| Website orders counted in GA4 | pass 1b, website channels | 85% (over 100% is never healthy) |
| Visits with a known source | pass 1, 100% minus Unassigned | 95% |
| Checkout steps recorded on the real page | pass 1, 100% minus the sandbox share of the checkout-start event | 95% |
| Visits on the site's own addresses | pass 1, site hostnames' share | 99% |
| Tracking tools that wait for consent | pass 4, vendors that sent nothing in the strict region over vendors seen | 100% |
| Triggers that fire a tag | pass 2 | 80% |

Write each as `- Label: value (healthy at N%)`. The value's last percentage draws the bar, and a value starting
with "over" draws it full. Paragraphs under the bullets become the note.

### How we checked

Cover the property, the container, the pages, the order export and its window, and what couldn't be checked:
checkout never completed, a container we can't read, a region we couldn't simulate. The colophon gives the data
window, where each number came from, the house thresholds, and anything simulated.

A tag that fires late in a hidden tab isn't missing, an ID-shaped parameter isn't personal data, and a 403 in the
automated browser isn't a broken endpoint. Check for each before it becomes a fix.

### Building it

```sh
node "${CLAUDE_PLUGIN_ROOT}/shared/report/build-report.mjs" <audit>/analytics-audit.md <audit>/report
```

Keep the scripts' printed output. **Never copy the order export.** It's customer data: read it where it sits, and
remind the user to delete it.

## From report to plan

Much of the work isn't in a repo:

- **GTM changes** are written as a change list for a person to apply in a named workspace. The
  audit's access is read-only, and it never publishes a container.
- **Customer Events pixels, GA4 settings, and app settings** are changes in an admin with no
  commit. List each with where it lives.

Things that recur:

- **Fixes aren't retroactive.** Past data stays wrong. Add a GA4 annotation on the day each fix
  ships, so trend lines are read correctly.
- **Confirmation is quick.** Realtime shows a fixed event within minutes; rerun pass 1 two days
  after a fix, since the last two days are incomplete.
- Fix one thing at a time where the fixes touch the same events, or the before-and-after can't be
  attributed.
