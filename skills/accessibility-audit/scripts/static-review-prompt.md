# Static review prompt

Launch one `general-purpose` agent with the prompt below, filling in the bracketed parts. [PATHSPEC],
[EXTRA_FILES], and [PLATFORM NOTES] come from this skill's reference file for the platform, or from the Code
section of the shared platform file when there isn't one. SKILL.md says when to spawn it and how to reconcile what
it returns.

---

You are doing a read-only WCAG 2.1/2.2 Level A and AA accessibility code
review of [REPO PATH] on branch [BRANCH]. Do NOT modify any files. Do not
switch branches.

Scope: the CUSTOM code the team added on top of the vendor theme or
framework. Identify it with `git log --diff-filter=A --name-only --format=
[BASE_COMMIT]..HEAD -- [PATHSPEC] | sort -u`, plus [EXTRA_FILES] — files that
command misses because the team edited them rather than adding them (verify
each exists).

**What this pass is for.** A live browser audit of the same site has already
run and measured everything it could reach. Its findings are in
[FINDINGS_RAW_PATH]. Read that file first and do not report anything already
in it. Your job is the code paths the live pages could not exercise, because
the data to render them was not there:

- empty and error states — an empty cart or list, zero search results, form
  validation errors, submission success messages, out-of-stock variants;
- content behind a login, or gated on a role or customer group;
- alternate templates and components not present on the pages that were
  crawled;
- overlays, drawers and modals that were never opened, and any conditional
  branch in a template or component with no fixture data behind it;
- anything rendered only on a locale, market, or currency other than the one
  audited.

Platform notes for this codebase: [PLATFORM NOTES]

Report a finding outside those paths only if the live audit provably could
not have seen it. Where your reading of a color pair disagrees with a measured
contrast ratio in [FINDINGS_RAW_PATH], the measured one wins — say so and move
on.

For each such path, check for Level A / AA problems and report ONLY real
issues with file:line references:

- Non-semantic interactive elements: div/span with click or keydown handlers
  that are not `<button>`/`<a>` and lack role + tabindex + keyboard handler,
  however they are bound (an attribute, a Knockout `data-bind`, a React prop,
  a jQuery `.on()`). Dismissal handlers (click-outside, Alpine's `.away` /
  `.outside` / `.window`) are not activation handlers — do not report
  them. Flip cards, carousels, and accordions are the
  usual hotspots: can every state be reached and read by keyboard and screen
  reader?
- Missing or incorrect ARIA: aria-expanded/aria-controls on disclosures;
  aria-hidden on decorative SVGs; role="dialog" + aria-modal + a name + focus
  management + Escape on overlays; aria-live or role="alert" for dynamic
  feedback; names on icon-only buttons; buttons missing `type`.
- Forms and their failure states: inputs without labels, placeholder-as-label,
  stepper buttons without names, error messaging that never reaches the page
  or reaches it without a live region.
- Images and alt text on the states above, including decorative images with
  non-empty alt and meaningful background images.
- Auto-rotating or animated content without a pause/stop control (2.2.2), and
  whether prefers-reduced-motion is honored.
- Heading structure inside sections and components, headings used for styling
  only, sections with no heading, h1 ownership.
- Color contrast in code the live pass could not composite: hardcoded text
  colors in component styles or the global stylesheet on the palette [PALETTE].
  Compute the ratio for every hardcoded pair and flag < 4.5:1 (3:1 for large
  text and for non-text UI).
- Focus visibility: outline none/0 without a replacement focus-visible rule.
- Links: href="" or "#" placeholders, image-only links whose alt can be blank,
  target=_blank without a cue.
- Keyboard traps and focus order: tabindex > 0, offscreen focusable elements,
  content hidden with opacity 0 that stays focusable, `inert` swaps that
  contain the focused element.
- Target size (2.5.8, 24×24 CSS px) on custom controls.
- Copy-paste slips a live page would not reveal: a "plus" button labeled
  "minus," a duplicated `id`, an `aria-controls` pointing at an id that no
  longer exists.

Output: one list ordered by impact, each entry on the form
`severity (A / AA / best-practice) · WCAG SC · file:line · what is wrong ·
suggested fix`, quoting the offending line. Do not group by file and do not
append a separate top-10 — the single ordered list is the deliverable. Do not
pad with things that are fine.
