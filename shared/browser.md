# Working in the browser

What every browser pass needs to know. Read it before the first one.

## Which browser

**Claude in Chrome** is the default. It's the user's own Chrome, so it gets past bot protection and has their
sign-ins. Invoke the `claude-in-chrome` skill first, then load its core tools plus the ones SKILL.md names in a
single `ToolSearch`.

**The DevTools MCP browser** is a clean, automated one. Cloudflare and similar services challenge it on many
sites. It's for what Chrome can't do: a complete network log, throttling, traces, and clean cookies in a fresh
`isolatedContext`.

A 403 there isn't a finding until the same address answers 403 in the user's Chrome too.

## What will bite

- **`javascript_tool` redacts.** It blocks any value containing a query string, anything shaped like a JWT
  (three dot-separated parts, so `www.example.test`, `div.card.open`, and `1.4.3` all count), and long
  Base64-like runs. One hit blocks the whole string it's in. The probes return objects rather than JSON strings
  and write dots as `[.]`; an ad hoc check has to do the same.
- **The tab is usually hidden.** Chrome throttles a background tab's timers, stalls `requestAnimationFrame`,
  and never matches `:focus-visible`. Smooth scrolling stalls too, so scroll with `behavior: 'instant'`. Read
  late, and check for effects (an attribute that flipped, focus that moved) instead of visuals.
- **Long scripts go in their own `javascript_tool` call.** Escaping one by hand inside `browser_batch` is where
  syntax errors come from.
- **The profile carries state.** A preview cookie from development can put the audit on an unpublished theme,
  and old consent cookies change what loads. Confirm the build on the first probe.
- **Never trigger an alert, confirm, or print dialog.** It freezes the tab for every later call.

## Never

- Place an order, enter payment details, or submit a form that creates a record.
- Type a password or a verification code. When a page asks for one, stop and hand it to the user.
- Work around a site's bot protection. Say what it blocked and report those checks as not run.
- Click Save, Delete, Publish, or Import in an admin during an audit.
