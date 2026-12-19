# WordPress, for the accessibility audit

What only this audit needs. The shared WordPress file covers recognizing the platform, the live build, the pages, the
scope, and the fix phase.

## Reading the probe

Handlers nearly all land in `byVia` as `jquery` and `jquery-delegated`.

## Probe settings

Add the site's form, popup, and B2B plugins to `IGNORE` by their class prefixes. `POPUPS`: newsletter popups and any consent plugin.

## Keyboard pass

The header menu and its mobile toggle (builder themes often switch to the mobile menu at a custom breakpoint, so check where); page-builder toggles, tabs, and sliders; WooCommerce's variation selects and swatches, AJAX add-to-cart, and the mini-cart; checkout's payment-method radios and error notices.

## Static review

- Pathspec: `wp-content/themes/<child> wp-content/plugins/<custom>`, for the team's own plugins. Never the parent theme or third-party plugins wholesale.
- Hand edits to a parent theme or a third-party plugin are modifications, which the pathspec command misses. Projects often mark them with a comment tag; the project's `CLAUDE.md` usually names it. Grep for it and pass the hits as `EXTRA_FILES`.
- Platform notes for the subagent: WooCommerce notices and form errors; jQuery click handlers on non-buttons; `wp_nav_menu` walker output; shortcodes and widgets with no content on the audited pages; logged-in-only and role-gated blocks.
