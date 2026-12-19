# HubSpot, for the accessibility audit

What only this audit needs. The shared HubSpot file covers recognizing the platform, the live build, the pages, the
scope, and the fix phase.

## Reading the probe

Themes built as HubSpot React projects often ship no client JavaScript, so an empty `byVia` can be accurate.

## Probe settings

`IGNORE` covers HubSpot chat and the cookie banner, and `POPUPS` removes the banner. Embedded forms stay in the scan, since their contrast and layout come from the theme.

## Keyboard pass

Navigation (an in-page anchor menu has to move focus to its target, not just scroll), any accordion (native `details` / `summary` is fine as it is), forms, and the chat launcher.

## Static review

- Pathspec: the theme folder's `templates`, `modules` or `components`, and `css`. Exclude vendored icon path data and other copied assets.
- Platform notes for the subagent: module fields whose defaults are empty (alt text, link labels); HubL `{% if %}` branches for empty fields; required fields and error rendering in custom forms.
