---
name: performance-audit
description: Run a Core Web Vitals audit of a live site (real-visit data from Chrome, then lab passes on LCP, CLS, INP, the waterfall, and third parties, plus a review of the repo's code) and publish a prioritized report, plus a fix plan on request.
argument-hint: "[url] [scope or ticket] [branch] [client logo]"
user-invocable: true
disable-model-invocation: true
---

# Performance audit (Core Web Vitals)

The deliverable is a **report in plain language for the person who owns the site, published as a page**. File
references stay in working notes, alongside an optional fix plan.

Read these first:

- the repo's `CLAUDE.md`, for the project's own traps
- `${CLAUDE_PLUGIN_ROOT}/shared/browser.md`, before the first browser pass
- `${CLAUDE_PLUGIN_ROOT}/shared/report.md`, before writing the report

**The governing rule: field data decides, lab data diagnoses.** Core Web Vitals is a statement about what real
visitors got, at the 75th percentile over 28 days. A number taken on one machine, once, is a clue about *why*.
Every lab number in the report explains a field number and never replaces one. When there's no field data, say so,
and never promote a lab reading into its place.

| Pass | Catches | Tool |
|---|---|---|
| 1. Field data | What real visitors got, the only pass or fail that counts | `crux-field-data.sh` |
| 2. Lab load | The LCP element and its stages, what shifts, the waterfall, weight, blocking resources | `vitals-page-probe.js` |
| 3. Interaction | Slow taps, long tasks, shifts and requests an interaction causes | `inp-recorder.js` |
| 4. Mobile | The phone layout on a good connection | DevTools `emulate`, or `resize_window` |
| 5. Static review | Causes in code the live pages never ran | subagent, `static-review-prompt.md` |

Pass 1 sets the agenda, and passes 2 to 4 explain it, in order. Spawn pass 5 at the start of pass 2 and collect it
before the report.

The scripts are in `${CLAUDE_SKILL_DIR}/scripts/`. Work in
`${user_config.audits_folder}/<client>/<YYYY-MM-DD>-performance/`, called `<audit>` below; expand a leading `~` to
the home folder.

## Inputs

- **The production URL.** A preview carries extra scripts, and a local server has no CDN, no compression, and no
  real latency. The platform file says how to confirm the live build.
- **The ticket or scope.** Anything bundled with it (an app being evaluated, a redesign to compare) gets its own
  section.
- **The repo and the branch that deploys the site**, for the file references.
- **`CRUX_API_KEY`** in the environment, optional. Without it, pass 1 uses the keyless PageSpeed API, whose quota
  is shared by every anonymous caller and often runs out. `/claudit:setup` explains how to get one.
- **The client's logo**, optional: a file or an image URL.

## Platform

- `${CLAUDE_PLUGIN_ROOT}/shared/platforms/<platform>.md`: recognizing it, the live build, the pages, the scope,
  where the code lives, and the fix phase. One each for Shopify, Magento, Lightning, Laravel, WordPress, and
  HubSpot.
- `${CLAUDE_SKILL_DIR}/references/<platform>.md`: the probe's settings, the usual causes, and the static review's
  pathspec. Shopify and Magento have one so far.

Where there's no file, use the shared file's Code section for the pathspec, and put what you learned in the final
message, so it can become a reference file.

## Tooling, and what will bite

Beyond the core Claude in Chrome tools, load `javascript_tool, browser_batch, resize_window,
read_network_requests, read_console_messages`. Load the DevTools MCP's `new_page, navigate_page, emulate,
evaluate_script, performance_start_trace, performance_stop_trace, performance_analyze_insight` too.

**The DevTools browser is worth one attempt here.** It alone can throttle the connection and record a trace, and
its pages are visible and focused, which Claude in Chrome's usually aren't. When the site challenges it, the trace
comes back empty, or Lighthouse answers 403, drop it and **say the throttled pass didn't run**. Never present
desktop numbers as mobile ones.

`performance_start_trace` gives up on a navigation after 10 seconds, so on slow sites drive the trace by hand:

```
performance_start_trace  reload: false, autoStop: false
navigate_page            type: "reload", ignoreCache: true, timeout: 100000
performance_stop_trace
```

`ignoreCache: true` is also how to get a genuinely cold run.

- **A hidden tab makes every timing meaningless.** Paint metrics stop at the first hide, and nothing renders. Take
  the timing passes in the DevTools browser, or have the user bring the tab to the front. The load probe's
  `trust.verdict` says whether to throw a run away. Throw it away.
- **An empty interaction log in a hidden tab is a failed measurement, not a clean page.** The click lands and the
  page responds, but the browser never reports its timing. `__pcheck` returns `measurementFailed` when that
  happens; check it before anything else.
- **One run isn't a measurement.** Take at least three per page and report the median, or say it was one run.
- **Discard an outlier out loud.** When one run disagrees with two that agree, drop it and say so in the colophon.
- **A warm cache isn't a first visit.** Hard-reload between runs. The probe reports `cachedResources`.
- **Never click before reading LCP.** It stops updating at the first interaction.
- **Never scroll before reading CLS.** Shifts a synthetic scroll causes land in it. Read the load numbers, then
  call `__scrollProbe()` and report what scrolling added as its own figure.
- **Most third-party files report no size.** `weight.opaqueCount` says how many. When it isn't small, size third
  parties from `read_network_requests` instead.
- **The browser keeps 250 resource entries by default,** which cuts the waterfall short on heavy pages. When
  `trust.resourceBufferFull` is true, call `performance.setResourceTimingBufferSize(1000)` and reload.
- **The Lighthouse score isn't Core Web Vitals.** It leaves INP out entirely, and a site can score 94 and fail.
- **`resize_window` may change nothing.** Confirm `innerWidth`, which the probe carries in `measuredAt`. The LCP
  element is often a different one at phone width.

## Pass 1: field data

Run this first, before opening a browser, for each page type with traffic of its own:

```sh
"${CLAUDE_SKILL_DIR}/scripts/crux-field-data.sh" <url> both
```

It prints the 75th-percentile LCP, INP, CLS, FCP, and TTFB for phones and desktops. Read it for:

- **Which device fails.** Phones almost always decide. When they disagree, the phone column is the audit.
- **Which record it used.** A page with little traffic falls back to the whole site, which averages every template
  together. The report says which one it got.
- **Which metric fails.** A site that passes LCP and fails INP doesn't need a waterfall audit.

Four outcomes look alike and mean different things:

1. **Numbers.** Read them as above.
2. **`API ERROR` about queries per day.** The shared quota ran out. Not a measurement, and not "no data." Get a
   key and rerun.
3. **`API ERROR` that the API isn't enabled.** The user turns it on at the address in the error, and it takes a few
   minutes to take effect.
4. **`NO FIELD DATA`.** Chrome has no record. Only this one supports saying so, and only after the site's own
   record was checked as well as the page's.

Field data covers 28 rolling days, so a fix shipped last week is at most a quarter of it.

**No field data doesn't mean no metrics.** Passes 2 and 4 measure LCP and CLS by the same definitions Google uses.
What's missing is the population, not the measurement, so say that. INP is the exception, since it needs people
tapping: pass 3's number is "the slowest interaction we measured," never INP. "No field data" isn't a pass, and
waiting 28 days to watch Search Console won't help, since nothing there will move. Say what you'll re-measure
instead.

**Run Lighthouse too,** through the PageSpeed API, for both `mobile` and `desktop`. It gives the score the client is
probably already quoting:

```sh
curl -sS "https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=<encoded>&strategy=mobile&category=performance&key=$CRUX_API_KEY"
```

The DevTools MCP's `lighthouse_audit` leaves performance out, so it can't replace this. Lighthouse's mobile run
uses a harsh connection, so its LCP reads far slower than yours; give both and say which is which. Its CLS covers
only the load, so it can call a page stable that a carousel shifts every few seconds. When that happens, say it:
it explains why nobody noticed.

## Pass 2: lab load

Take the page types from the platform file, not just the homepage. For each, load it, wait 4 to 5 seconds, confirm
the tab is visible, and run `vitals-page-probe.js` in one call. Do three runs with a hard reload between them.

- **`trust`** comes first. Discard the run if it says to.
- **`lcpAttribution`** splits the wait into four stages: the server's response, the delay before the element's file
  is requested, the download, and the gap before it's drawn. **The biggest one is the fix.**
- **`clsAttribution`** gives the worst 5-second window, scored the way Chrome does, and what moved.
- **`renderBlocking`, `weight`, `origins`, `uncompressed`, `bigOrSlow`** say what the page carries and whose it is.
- **`images`** holds the usual wins: `lcpImageLazy`, `aboveFoldLazy`, `noDimensions`, `oversized`.
- **`fonts`, `hints`, `dom`, `longTasks`.**

Then call `__scrollProbe()` and record its numbers separately.

The probe's `OWN_HOSTS` and `IGNORE` decide what counts as the site's own. A CDN counted as a third party makes the
whole weight section wrong, so check both against `origins`, and change them in a scratchpad copy of the probe.

**On a very heavy page, install the observers before navigating.** The buffer can drop entries before the probe is
pasted, which returns `lcp: null` and `cls: 0` and looks exactly like a fast, stable page. Pass `navigate_page` an
`initScript` that observes `largest-contentful-paint`, `layout-shift`, and `longtask` into a global, read it after
a settle time, and score shifts in the same 5-second windows with 1-second gaps. Check any null or zero this way.

**Prove a site-wide finding on three page types** before writing it that way. `curl` and `grep -c` are the cheapest
way, where the site allows them.

## Pass 3: interaction

Paste `inp-recorder.js` once per page, then do what a visitor does: open the menu, search, open the cart, change a
variant and a quantity, filter a list, open a lightbox. Bracket each one with `__pcheck('open cart')`, inline in a
`browser_batch` next to the key press.

Each interaction has three phases. **Input delay** means something else was running when the tap landed, usually a
third party; `worstLongTask` names it where the browser can. **Processing** is the site's own handler.
**Presentation delay** is the work the handler caused. `clsAdded` is a shift the load pass can't see.

`inpPercentileMs` reads higher than field INP, because a short session never moves off its worst tap. Report it as
the slowest interaction measured.

## Pass 4: mobile

In order of preference:

1. **The DevTools browser**, with `emulate` set to a phone viewport and `Fast 4G`, then a trace. It's the only way to
   get both the layout and the connection.
2. **`resize_window` and the probe again**, once `innerWidth` has moved. That gets the layout, not the connection.
3. **Neither.** Say so.

**Use `Fast 4G` with no CPU throttling.** A harsher profile makes a more dramatic number, and then the first person
who opens the site on their own phone gets something else and doubts the rest of the report. A page that misses the
target on a good signal is also the stronger argument. Keep a desktop run beside it: when desktop is fast and
phones are slow, the owners can't see the problem from their own desks, and that gap explains the audit.

At phone width, identify the LCP element again and redo the interaction pass.

**Watch any page with a rotating element for at least 60 seconds.** A carousel or sticky bar can shift the page
forever, starting after the load metrics settle. Evenly spaced shifts of equal size are a timer, and the interval
usually matches a setting you can find.

## Pass 5: static review

Spawn one `general-purpose` subagent with `${CLAUDE_SKILL_DIR}/scripts/static-review-prompt.md`, filling in the
pathspec and notes from the platform file and pointing it at `<audit>/findings-raw.md`. It looks for causes a
waterfall can't show and paths the browser never ran. Where it and a measurement disagree, the measurement wins.

## The report

Follow `${CLAUDE_PLUGIN_ROOT}/shared/report.md`. The voice skill is `${user_config.voice_skill}`; when that's empty,
write by those rules alone. This section is what only this report needs.

It opens with the three metrics as gauges, then ranks the fixes. The only jargon it keeps is the three names the
owner sees in Search Console and every tool: LCP, CLS, and INP.

**Front matter** adds `build` and `field`, the real-visit data behind the gauges: "Phones, December 7, 2026, to
January 3, 2027," with "across the whole site" when that's the record it used. Start it with `none` when there's no
field data ("none, too few visits"). The gauges then say they're lab tests and show no pass or fail.

**What visitors experience** takes one bullet per metric, in this order, with the lab number beside it when you have
both. Add TTFB when the server is the problem.

```
- LCP: 4.31 s (lab 1.85 s). Most of that wait is one image downloading.
- INP: 168 ms
- CLS: 0.18 (lab 0.02)
```

The builder rates each against Google's thresholds on a fixed scale, so reports compare with each other. Leave out
INP when there's no field data, and say in How we checked what the slowest interaction was. A paragraph above the
bullets can say in plain words that a quarter of visits were worse than these numbers.

**Where the wait goes** takes the four LCP stages, in order, from the run the gauge's lab number came from. **What
the page carries** takes the heaviest few, with `(own)` after the site's own:

```
### Where the wait goes

- Server response: 0.9 s
- Before the image is requested: 0.5 s
- Downloading it: 2.0 s
- Before it's drawn: 0.9 s

### What the page carries

- Your theme: 346 KB (own)
- Review app: 568 KB
```

**Kinds:**

- `lcp`: How long before the page is usable. The image at the top, what the browser waits for, the server.
- `cls`: Whether the page holds still. Things that push it around, space never reserved.
- `inp`: Whether it responds when you tap. Work that blocks the tap.
- `weight`: What the page is carrying. Other people's code, heavy images, fonts. Use it with the metric it hurts.

**Rank** by measured effect on the metric that fails. Prefer a number a person can feel: "The main image takes 4.3
seconds to appear on a phone" lands, and "LCP is 4310 ms at p75" doesn't. Many of the biggest fixes aren't
development work, and the owner chip is what lets a client act on them.

**How we checked** says the gauges are what real visitors recorded rather than a testing tool's score, which pages
were measured and on what, and what couldn't be. Include the Lighthouse scores if the client has seen one. **The
colophon is the credibility here:** the field window, the device, whose record it was, and how the lab numbers were
taken (cold cache, how many runs, the width, the connection), since anyone with another tool can get another number.

**Not ours to fix** gives what each third party costs, which is what makes the case for removing one.

### Check the cause, not just the number

A tool's measurement is evidence, and its explanation is a guess. Two that have been wrong before:

- **DevTools blaming a shift on "an unsized image."** It reaches for the nearest one. Check the element for a width,
  height, or aspect ratio, and look at the shifts' spacing: even spacing is a timer.
- **An image format read from the address.** Most CDNs send WebP or AVIF for a `.jpg` address. Confirm with
  `curl -I -H 'Accept: image/avif,image/webp,image/*'` and read the `content-type`.

A lazy image below the fold is correct, a deferred script doesn't block, and a shift within 500 ms of a tap doesn't
count.

```sh
node "${CLAUDE_PLUGIN_ROOT}/shared/report/build-report.mjs" <audit>/performance-audit.md <audit>/report
```

## From report to plan

Order by measured effect over risk, one commit per phase. This order is right for most sites:

1. **The LCP element.** Not lazy, high priority, preloaded, served at the size it's shown.
2. **The first paint.** Defer head scripts, drop `@import`, `font-display: swap`, delete preloads nothing uses.
3. **Space** (CLS). Dimensions on every image, reserved height for banners and embeds, nothing inserted above what's
   already there.
4. **Third parties.** Delete the dead ones, defer the rest, load widgets on interaction. It needs the client's
   decisions, so it gets its own conversation.
5. **INP.** Break up long tasks, debounce input handlers, make scroll and touch listeners passive.
6. **The server.** Caching, and the template cost the static review found.

Measure one change at a time, or nothing can be attributed afterward. Re-verify on the same page, at the same width,
with a cold cache, three runs. **Real-visit data takes 28 days to show a fix.** Tell the client that when the work
ships, not when they ask why Search Console hasn't moved.
