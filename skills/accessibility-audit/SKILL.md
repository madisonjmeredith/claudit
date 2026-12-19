---
name: accessibility-audit
description: Run a WCAG 2.2 Level A/AA accessibility audit of a live site (axe-core, keyboard and focus checks, a mobile pass, and a review of the repo's code) and publish a prioritized report, plus a fix plan on request.
argument-hint: "[url] [scope or ticket] [branch] [client logo]"
user-invocable: true
disable-model-invocation: true
---

# Accessibility audit (WCAG 2.2 A/AA)

The deliverable is a **report in plain language for the person who owns the site, published as a page**. File
references stay in working notes, alongside an optional fix plan. Level A and AA only, unless the user asks for
more.

Read these first:

- the repo's `CLAUDE.md`, for the project's own traps and the failures the client has already accepted. An
  accepted failure still goes in the report, as a client decision, so it doesn't read as missed.
- `${CLAUDE_PLUGIN_ROOT}/shared/browser.md`, before the first browser pass
- `${CLAUDE_PLUGIN_ROOT}/shared/report.md`, before writing the report

Passes 1 to 4 run in order against the live site, and each catches what the last one can't. Pass 5 is a subagent.

| Pass | Catches | Tool |
|---|---|---|
| 1. axe scan | Contrast, names, roles, ARIA validity, labels | `axe-page-probe.js` |
| 2. DOM probes | Click handlers on plain elements, hidden elements that take focus, autoplay, target size, landmarks, headings | the same script |
| 3. Keyboard walks | Focus order, focus visibility, dialogs, Escape, focus return | `focus-recorder.js`, `dialog-check.js` |
| 4. Mobile | Drawers, hidden footer links, overflow, small targets | `resize_window`, then the probe again |
| 5. Static review | Code paths the live pages never reached | subagent, `static-review-prompt.md` |

The scripts are in `${CLAUDE_SKILL_DIR}/scripts/`. Work in
`${user_config.audits_folder}/<client>/<YYYY-MM-DD>-accessibility/`, called `<audit>` below; expand a leading `~`
to the home folder.

## Inputs

- **The production URL.** Staging often differs, so audit production unless the project's `CLAUDE.md` rules it
  out. The platform file says how to confirm the build in the first probe.
- **A signed-in session**, when part of the site needs one. The user signs in in their own Chrome.
- **The ticket or scope.** Anything bundled with it (a consent tool to check, a third-party app) gets its own
  section.
- **The repo and the branch that deploys the site**, for the static review and the file references.
- **The client's logo**, optional: a file or an image URL.

Production is live, so the audit creates no real data. Add one item to the cart, load checkout up to Place Order,
and remove the item afterward. **Never place an order.** Where a form asks for an email, use one the team
controls, since an abandoned cart can start an email sequence. Submit forms empty to see their errors, and never
send one that would create an account, a message, or a review. The order confirmation page stays unchecked, and
the report says so.

## Platform

The method holds everywhere. Two files hold what changes:

- `${CLAUDE_PLUGIN_ROOT}/shared/platforms/<platform>.md`: recognizing it, the live build, the pages, the scope,
  where the code lives, and the fix phase
- `${CLAUDE_SKILL_DIR}/references/<platform>.md`: the probe settings, the keyboard walks, and the static review's
  pathspec and notes

There's one of each for Shopify, Magento, Lightning, Laravel, WordPress, and HubSpot. Identify the platform from
the repo before pass 1, then confirm it against the first probe's `platform` list. That list is tells, not a
verdict, and a hybrid site can switch stack from page to page, so record the tells per page.

On a platform with no file, run the method as written, ask the user where the custom code is, and treat nothing
as out of scope without checking it. Put what you learned in the final message, so it can become a reference file.

## Tooling, and what will bite

Beyond the core Claude in Chrome tools, load `javascript_tool, browser_batch, resize_window,
read_console_messages`. Never use the DevTools MCP browser to get around a bot challenge.

- **Edit copies of the scripts, never the installed ones.** When a site needs its own `IGNORE` or `POPUPS`, copy
  the probe to the scratchpad and change it there.
- **axe comes from cdnjs at run time.** If a site's security policy refuses the fetch or the `eval`, record the
  page as not scanned rather than clean.
- **Scroll before measuring.** Themes fade content in on scroll, and axe treats text at `opacity: 0` as hidden.
  The probe scrolls first and reports how far it got in `scrolled`.
- **`axe.run` is what can hit the 45-second limit** that freezes the tab, not the scroll. On a page that gets
  close, split `axe.run` and the DOM probes into two calls.
- **Wait a few seconds after each navigation,** and recheck anything that looks like a timing problem before
  calling it one. The first click after load can be dead in a hidden tab.
- **`resize_window` may report success and change nothing.** `outerWidth` moves while `innerWidth` stays put.
  Always confirm `innerWidth`. When it won't move, say so in the report, and check what's still checkable: drawer
  semantics, real buttons, and names are in the markup at every width, and mobile-only colors can be read from the
  stylesheets. Target sizes and overflow can't be had that way.
- **Popups steal focus and keys.** The probe removes everything matching `POPUPS` on each run and reports the
  count. The shipped list covers one Klaviyo modal and the OneTrust, Cookiebot, and HubSpot banners. Widen it for
  the site before the keyboard pass. A first-party consent banner is the site's own markup: audit it once, on the
  first page, before adding it.

## Passes 1 and 2: the page scan

For each page type in the platform file: `navigate`, wait 4 to 5 seconds, and paste `axe-page-probe.js` in one
`javascript_tool` call. It returns:

- **`violations` and `incomplete`.** axe's findings with impact, WCAG tags, and up to four targets. Contrast
  failures carry the colors, ratio, and size. `incomplete` is what axe couldn't compute, usually text over
  gradients and photos; check those by eye, or sample the rendered pixels.
- **`nonSemanticClick`.** Click handlers on elements that aren't interactive and have no `role` and `tabindex`.
  It sees attribute bindings, Knockout, React's `onClick`, and jQuery, and `via=` says which. Confirm one before
  writing it up, since a delegated or React hit can be a container or a backdrop. `byVia` counts every handler by
  kind: a page whose framework has no entry there is unseen, not clean. `addEventListener` and Vue stay
  invisible, so say that in the notes rather than clearing 2.1.1.
- **`focusableInvisible`.** Focusable elements under a hidden ancestor. **This over-reports badly and is never
  written up unverified.** The browser drops `display: none` and `visibility: hidden` from the tab order by
  itself, so only `opacity: 0` and offscreen transforms leave a real stop. Call `.focus()` on each candidate and
  keep those where `document.activeElement` is the element. Hundreds falling to zero is the normal result.
- **`autoplay`.** Infinite animations, slider libraries set to rotate, autoplaying video, marquees, and any pause
  button. The pause search covers the whole page and reads English, so confirm the control belongs to the moving
  region before writing or clearing 2.2.2.
- **`measuredAt`.** The width of this run. Target sizes and overflow are only true at that width.
- **The rest:** headings, landmarks, the skip link, targets under 24 by 24, unlabeled inputs, icon-only controls
  with no name, images with no `alt`, untitled iframes, empty links, links that open a new tab without a cue, and
  positive `tabindex`.

`ignoredThirdParty` holds what the `IGNORE` pattern kept out of the site's own findings. It's the raw material for
Not ours to fix. Extend `IGNORE` rather than filtering by eye.

**The client's logo:** unless one was supplied, paste `${CLAUDE_PLUGIN_ROOT}/shared/scripts/client-logo.js` once on
the homepage. Its `note` says what each field means. The report's bar is white, so pass over a light logo for its
dark twin. An inline SVG exists only in the page: read `window.__logoSvg[svgIndex]` before navigating away.

Spawn pass 5 once the first page's results are in `<audit>/findings-raw.md`.

## Pass 3: keyboard walks

Paste `focus-recorder.js`, press `Tab` with `repeat` (30 to 50), then read `window.__focusLog`. Look for:

- stops on things nobody can see (closed menus, offscreen drawers)
- stops with no outline and no shadow (2.4.7). `:focus-visible` never matches in a hidden tab, so check
  `window.__focusVisibleRules`, the rules the stylesheets declare, before writing one up.
- long runs that skip a whole region
- an order that jumps around the page

Then test every overlay. Paste `dialog-check.js` once per page, and take a snapshot with `__dcheck('#trigger')`
between key presses, inline in a `browser_batch`. The panel defaults to the trigger's `aria-controls`. A
`resolvedFrom: "none"` result is a finding about the trigger, not proof that the panel failed.

1. Focus the trigger and press `Return`. The panel has a role, `aria-modal`, and a name, and focus is inside it.
2. Press `Tab` twice. Focus is still inside.
3. Press `Escape`. The panel closed **and focus went back to the trigger**.

Do this for each overlay the header owns and each one the platform file lists. Test any custom pattern (flip
cards, accordions, tabs) the same way: activate it by keyboard and see where focus is afterward. Swapping `inert`
or `display: none` onto whatever holds focus drops it to the top of the page.

## Pass 4: mobile

`resize_window` to the narrowest width it accepts, confirm `innerWidth`, reload, and run the probe again. Check
that the menu button is a real button, the drawer is a named dialog that's inert while closed, collapsed footer
links can be reached, nothing runs past the edge outside a carousel, and header controls are at least 24 pixels.

## Pass 5: static review

Spawn one `general-purpose` subagent with `${CLAUDE_SKILL_DIR}/scripts/static-review-prompt.md`, with the pathspec
and notes from this skill's platform file. Its job is the states the browser couldn't reach: the empty cart, form
errors, sold-out products, signed-in blocks, overlays never opened. It isn't a second opinion on what passes 1 to
4 measured, so hand it `findings-raw.md`.

Where it and a live pass disagree on a ratio, the rendered measurement wins. A ratio it worked out from the code
on a state nobody could render goes in the report labeled "computed." Its other findings join the groups below
with the rest, marked as found in the code.

## The report

Follow `${CLAUDE_PLUGIN_ROOT}/shared/report.md`. The voice skill is `${user_config.voice_skill}`; when that's empty,
write by those rules alone. This section is what only this report needs.

**This report is organized by conformance level,** because that's what a client is measured on: `### Level A`,
then `### Level AA`. Under each, `**group**` lines named for what a visitor runs into, never for the criterion. A
finding's level comes from its criterion, not its group. Order the groups by how many people each one shuts out,
and leave out any with no findings. These cover almost every audit:

- Level A: **Getting around without a mouse**, **Content that moves on its own**, **Labels, errors, and link
  text**, **Announcements and page structure**
- Level AA: **Text too faint to read**, **Being able to see where you are**, **Things too small to tap**,
  **Announcements and page structure**

**Findings** are bullets: the lead, the success criterion in parentheses, then who it shuts out and the number that
proves it. Several criteria go in one pair of parentheses, `(2.1.2, 2.4.3)`. The numbers are what make it
credible: 12 of 30 footer links, 2.81:1 against a required 4.5:1, 20 by 20 pixels, rotating every 5 seconds.

**Contrast** findings have shapes of their own. The builder draws the first as a swatch and checks the ratio
against the colors, and the second as a bar:

```
- Sale button "Shop the sale": #ffffff on #e8a838, 2.08:1 (needs 4.5:1)
- Homepage headline: 43.2% over a photo (needs 3:1)
```

The quoted words become the swatch's text. Add `regular` at the end when the text isn't bold. The photo figure is
the share of the text's background that falls short, sampled from the rendered pixels.

**A finding the client has to call** starts with `Client decision:` and has a matching question under Your
decisions.

**Front matter** adds `build`. There are no `stat` lines: the masthead counts each level.

**How we checked** names the pages, on desktop and mobile, and what couldn't be: what the platform puts out of
scope, pages behind a login nobody could supply, a width the tools couldn't reach. The colophon gives the
conformance target and how the harder numbers were taken.

An element that sits hidden with `role="alert"` and appears on an error is correct. Re-read each mechanism before
it becomes a finding.

```sh
node "${CLAUDE_PLUGIN_ROOT}/shared/report/build-report.mjs" <audit>/accessibility-audit.md <audit>/report
```

## From report to plan

Order the work by level and by how far each change reaches, one commit per phase:

1. Anything bundled (consent, scripts), since it stands alone.
2. Keyboard and focus (A): real buttons, dialog semantics, `inert` on closed overlays, and focus return on every
   way of closing, not only Escape.
3. Motion (A): pause controls, pausing on focus, reduced motion honored.
4. Names, links, and forms (A): names that say what they act on ("Remove Blue Tee," not "Remove"), errors in a
   `role="alert"` region, underlined inline links, alt fallbacks.
5. Contrast and focus visibility (AA): compute ratios before picking colors, and put the focus ring in one global
   stylesheet. On Tailwind, `focus:outline-none` has a specificity of (0,2,0), so use
   `input:focus:focus-visible`.
6. Structure: landmarks, labeled navs, live regions, heading levels, `aria-hidden` on decorative icons.

Fix the site's own focus or modal pattern rather than adding one-off `.focus()` calls. After each phase, rebuild or
clear caches the way the platform file says, then re-verify only the pages that phase touched with the pass that
measures it. Run the whole probe across every page type once at the end.
