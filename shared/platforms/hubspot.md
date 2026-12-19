# HubSpot CMS

## Recognize it

- `_hsq` or `hubspot assets` in the probes' `platform` list.
- Themes built as HubSpot React projects have hashed CSS-module class names and often no client JavaScript at
  all. Classic HubL themes may load jQuery.
- In the repo: `*.hubl.html` templates, and `hsproject.json` or a theme folder with a `theme.json`.

## Audit the right build

There's usually no staging. The local `hs` dev server injects CSS that production drops, so a page can look
right locally and still be broken once published. Audit the published page, never the dev server.

## Access

Usually public. Password-protected and membership pages need the user to sign in.

## Pages to audit

One page per template the site uses (home, landing, blog, post), plus HubSpot's own pages: 404, search results,
subscription preferences, and the password prompt.

## Scope

- The theme's templates, partials, modules, and CSS are in scope.
- Forms, chat, the cookie banner, CTAs, and meeting embeds are set up in the HubSpot portal, and their markup
  comes from there. The fix is a portal setting; the theme CSS that styles them is ours.
- Page text lives in module field defaults in the repo or in the page editor. Say which.

## Code

- Custom code lives in the theme folder's `templates`, `modules` or `components`, and `css`. Skip vendored icon
  data and other copied assets.

## Fix phase

- `hs project upload` (or `hs upload`) publishes straight to the client's portal, with no staging in between.
  Confirm the target portal in the project's `CLAUDE.md`, and never upload without the user's go-ahead.
- Changing a module field's default doesn't change pages that already overrode it in the editor.
- Wait for the deploy to finish, then re-verify on the published page.

## Report

- Build label: "Theme," with the theme's name.
- "Not ours to fix": portal widgets only when the client can't change them either.
