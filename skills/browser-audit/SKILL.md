---
name: browser-audit
description: Compare a site's pages across real browsers and devices (BrowserStack, plus Safari on this Mac), with a free dry run and a pilot before spending minutes, and publish a prioritized report of what differs. Covers Shopify and Magento in depth, with a basic mode for any other site.
argument-hint: "[url, client, or ticket] [theme ID | live] [dry | pilot | rerun <run> | review <run>]"
user-invocable: true
disable-model-invocation: true
---

# Browser audit

Screenshot every important page and state of a site in each target browser, lay the same screenshot from every
browser side by side, read every sheet, and report what differs. The point is what one browser gets wrong: a layout
that breaks on one phone, a control that renders differently in Safari, a page that scrolls sideways on Android.
Testing that features work (checkout, forms, emails) belongs to the QA sheet.

Read these first:

- the repo's `CLAUDE.md`, when there's a repo
- `${CLAUDE_PLUGIN_ROOT}/shared/platforms/<platform>.md` once you know the platform, and on Shopify or Magento also
  `${CLAUDE_SKILL_DIR}/references/<platform>.md`
- `${CLAUDE_PLUGIN_ROOT}/shared/report.md`, before writing the report

Everything runs through one command, called `bs` below:

```
"${CLAUDE_SKILL_DIR}/scripts/bs" --audits "${user_config.audits_folder}" <command> <client> ...
```

It installs its own packages on first use. `bs help` lists the commands. `<client>` is the client's folder name in
the audits folder: lowercase letters, digits, and hyphens.

**What a run does to the site:** it adds one item to a cart on each device that runs the cart step, and its page views
reach the site's analytics. It never checks out, places an order, submits a form that creates a record, or enters an
email address.

**BrowserStack minutes are a budget.** Anything that can be proved for free (settings, selectors, the script itself)
is proved on this Mac first.

## Where things live

- **Settings:** `<audits folder>/<client>/browser/config.json`, with the screenshots `bs init` took in `discovery/`.
  They're reused by every run.
- **Runs:** name a real run for its date, and it goes in `<client>/<YYYY-MM-DD>-browser/` beside the client's other
  audits. Any other name is a trial, kept in `<client>/browser/runs/<name>/`.
- **Credentials:** `BROWSERSTACK_USERNAME` and `BROWSERSTACK_ACCESS_KEY` from the environment, or from
  `~/.config/browserstack/credentials.env`.
- **Minutes:** `browserstack-usage.jsonl` in the audits folder. `bs durations` adds each session's billed time, and
  `bs usage` totals it per BrowserStack user. BrowserStack's API doesn't report the minutes left, so this is the only
  running count, and it only knows about runs made from this Mac.

Nothing goes in the client's repo.

## Inputs

All optional:

- **The site:** a URL, a `myshopify.com` handle, or a client that already has settings.
- **A theme ID or `live`**, on Shopify.
- **A ticket.** Read it and its comments for the site, the build under test, the devices and pages the reporter cares
  about, and the deadline.
- **A mode:** `dry` stops after step 3. `pilot` stops after the two reference sessions in step 5. `rerun <run>`
  repeats an earlier run's devices after fixes. `review <run>` starts at step 6 with a run that already exists.

## 1. Check the setup

Run `bs doctor` and fix what it flags. `/claudit:setup` walks through each piece.

- **Credentials:** the person creates the file themselves, from BrowserStack under Account > Settings > Automate.
  Never ask for the key in chat.
- **Safari:** `mac-safari` drives this Mac's own Safari, which needs Safari > Settings > Developer > "Allow remote
  automation." Only the person can switch that on.

## 2. Settings for the site

When `config.json` exists, reuse it. Check that its build is still the one under test and that its pages still exist,
then go to step 3.

Otherwise draft one:

```
bs init <client> --site <address> --name "Client name" [--ticket KEY] [--theme ID|live] [--repo DIR] [--admin]
```

It opens Chrome windows on the person's screen, so tell them first. It works out the platform, waits for a popup, finds
the header's menu, search, and cart buttons, adds an item to a cart to find the cart drawer, repeats at phone width, and
picks pages. On a site that isn't Shopify or Magento it stays basic: it takes pages from the header's links and has no
cart step until you add one.

**A site behind HTTP Basic Auth** needs `QA_SITE_AUTH=user:password` in the environment, set by the person in their own
terminal. Safari refuses an address with a sign-in in it, so leave `mac-safari` out. On BrowserStack the sign-in ends up
in the session logs, so `bs run` refuses without `--send-auth`: ask first, and try one iPhone session before the rest,
because iPhones and iPads run Safari too.

Then check its work, because discovery is a guess:

1. Read every line it printed and look at every screenshot in `discovery/`. The menu shot should show an open menu, the
   search shot a typed query, the cart shot the drawer with an item, and the popup shot the popup.
2. Confirm each selector against the templates when there's a repo, and correct `config.json`.
   `${CLAUDE_SKILL_DIR}/references/settings.md` has every field, and `example-shopify.json` and `example-magento.json`
   beside it are complete files.
3. Choose the pages a reviewer would care about: one product per layout in use, one busy category and one plain one,
   the pages the ticket names, and the cart. The platform file says more.
4. Give every page a plain `label`. Labels appear in the published report.

## 3. Free dry run

Prove the settings and the script before spending a minute:

```
bs run <client> --targets debug-desktop,debug-phone --run dry-1
bs sheets <client> --run dry-1
```

`debug-desktop` is Chrome on this Mac at 1440px, and `debug-phone` is Chrome emulating a 390px phone. Both open visible
windows; `--headless` hides them, but bot protection blocks hidden ones more often.

The dry run passes when every step has screenshots and no `step-error`, the popup was captured and then closed, and the
state shots (`*-popup`, `nav-*`, `search-open`, `cart-drawer`, `*-added`, `*-option`) show what their names say. Fix the
settings and rerun only the failing steps, with `--steps a,b` and the same `--run`.

Look at it as a reviewer too. An empty menu or a JavaScript error shows up here for free.

If bot protection challenges the phone emulation, prove the phone selectors from `discovery/` instead and let the
desktop dry run stand for the rest. Never try to get around a challenge.

Then run Safari, which is free and a real result, under the name the real run will use. It takes over a Safari window
for a few minutes:

```
bs run <client> --targets mac-safari --run <YYYY-MM-DD>
```

## 4. Plan the spend

Run `bs usage` and `bs devices`. Then tell the person, before any BrowserStack session starts:

- the devices `bs devices` resolves to today
- the estimate: 2 to 6 minutes for a full-tier device and 1 to 2 for a short-tier one
- the minutes used so far, against their plan's allowance (ask what it is)
- what the run does to the site

Wait for a go-ahead, unless the person already gave one for this run. If minutes are short, drop short-tier devices
before full-tier ones, and a repeated engine (Edge after Chrome) before a distinct one.

## 5. Run on BrowserStack

Pilot with the two reference browsers, under the same run name:

```
bs run <client> --targets win-chrome,iphone --run <YYYY-MM-DD>
```

The run prints the billed minutes per session when it ends. Project the rest from them, and stop and say so if it would
overrun the budget. Otherwise run the remaining devices in one call, so they run in parallel.

When a session fails:

- **`Unable to communicate to node`, or a step that ran past the time limit:** a real device hung. Rerun that device
  with `--steps` for the missing steps. Results merge into the same run.
- **`bot protection did not clear`:** the site blocked the browser. Don't retry: every retry costs minutes and makes the
  block stricter. Report it, and suggest the client allow BrowserStack's traffic, or that the pass run on a staging
  address without the protection.
- **`wrong theme`:** the Shopify preview didn't stick. Check the theme ID.
- **`the storefront is password-protected`:** add the storefront password to the settings as `password`.

## 6. Contact sheets

```
bs sheets <client> --run <name>
```

It writes `sheets/<group>/*.jpg` with a column per browser, `probe-diff.json`, and `report.html`, and prints what the
layout probe flagged. Read the flags first, because they say where to look:

- `horizontal-overflow`, `layout-widened`, and `wider-than-screen` on a phone are almost always real.
- `section-height` between phones of different widths often isn't.
- `other-theme` means some pages run a different theme, which happens partway through a migration. Decide whether those
  pages belong in this audit.

## 7. Review every sheet

Follow `${CLAUDE_SKILL_DIR}/references/review.md`. In short: split the sheets across subagents, have each confirm what
it reports against the full-size screenshots, then check every finding yourself with `bs compare` and trace its cause in
the repo. A finding nobody has seen at full size doesn't get reported.

## 8. Write the report

The words live in `findings.json`, in the run's folder. `${CLAUDE_SKILL_DIR}/references/findings.md` has its format.
Follow `${CLAUDE_PLUGIN_ROOT}/shared/report.md` for voice, owners, and what stays out. Voice skill setting:
"${user_config.voice_skill}" (empty means none). When it's set, the voice skill writes the prose fields and leaves the
rest alone.

```
bs report <client> --run <name>
bs share <client> --run <name>
```

`bs report` rebuilds the local `report.html` and writes `qa-sheet-browsers.json`, the rows the `qa-sheet` skill takes as
`browsers`. `bs share` builds the page to publish in the run's `share/` folder and prints the files to publish. Look at
it once at desktop and phone width, then publish it the way the shared rules say.

Session video links carry BrowserStack access tokens. They stay in `report.html`, which never leaves this Mac.

## 9. Report back

Lead with the verdict: whether anything needs fixing before launch. Then the report's link, the findings in order with
their devices and pages, the minutes used, anything that differs from the plan (a device swapped, a step that never
captured), what the pass didn't cover, and the run's folder.

When the ask includes fixing, follow "From report to plan" in the shared rules. After the fixes deploy, `rerun` the
affected devices and steps under a new date and compare.

## Things that went wrong before

- **In-page `fetch` fails on real iPhones and Android phones.** Steps load pages and click; they never call `fetch`.
- **A popup came back in a retry** that didn't start on the home page. Every session waits for the popup once and closes
  it before its first screenshot.
- **Plain `curl` gets a bot check** on many stores, so discovery runs inside Chrome.
- **Repeated test loads make bot protection stricter.** Run early, run each device once, and don't retry a challenge.
- **Safari on the Mac drops some clicks** without an error. The runner checks that each click reached the page and clicks
  by script when it didn't, so a dead control in `mac-safari` still needs a check by hand.
- **Safari on the Mac ignores hovering while another window covers it,** and every menu comes back "did not open." Leave the
  Mac alone while `mac-safari` runs, and don't run a local Chrome target at the same time from another shell.
- **Safari on the Mac remembers a dismissed popup** between runs. A "popup did not appear" note on `mac-safari` alone
  isn't a finding.
- **Some sites stall in a tab Chrome thinks is hidden**, and leave sections blank. If a local run shows blank sections or
  dead first clicks, check `document.visibilityState` before blaming the site.
- **Android Chrome widens its layout to fit something too wide** instead of scrolling sideways. `layout-widened` catches
  it.
- **One browser, one odd layout, once** is often a startup race. Reload it by hand before calling it a browser bug.
- **Store data looks like a rendering bug.** An empty phone menu can be a missing menu, not CSS. Check the data first.
- **A jump from the bottom of a page to the top** can leave a sticky bar in a state no visitor sees. The runner scrolls
  back up a screen at a time.
