# Claudit

A Claude Code plugin. This repo is both the marketplace (`.claude-plugin/marketplace.json`, source `./`) and the plugin.

## Commands

```sh
claude plugin validate --strict .
claude --plugin-dir .    # a session with this working copy loaded, no install needed
node --test tests/
node --test --test-name-pattern='example settings' tests/browser-audit.test.mjs    # one test
node scripts/check-private.mjs --history    # before every push
skills/setup/scripts/check ~/Web/cadencelabs/audits ~/.config/claudit/google-oauth-client.json
```

The tests cover syntax, the report builder, and the pure logic. What runs inside a page can only be proved on a live one,
so after changing a probe, run it against a public demo store.

## This repo is public

- Client names, store handles, property IDs, ticket keys, home-folder paths, and people's names and emails stay out of every
  file and commit, apart from the author links in the manifests. The company's own details are fine. Examples use
  `example.test`, `ABC-123`, and made-up stores.
- `scripts/check-private.mjs` looks for them. It reads client names from `~/.config/claudit/private-names.txt`, which never
  goes in the repo, and warns when that file is missing.
- A lesson learned on a client's site goes in without anything that could identify the client, including an unusual
  combination of tools.
- Audit output, saved API responses, and the Google OAuth client file are never committed.

## How the pieces connect

- **One report, five audits.** `shared/report.md` holds the rules for every report's words. `shared/report/audits.mjs` has
  what differs per audit, `page.mjs` draws the page, and `build-report.mjs` turns a Markdown draft into it. The browser audit
  has screenshots the draft format can't carry, so its `share.mjs` builds from `findings.json` and calls `page.mjs` itself. A
  change to the look goes in `page.mjs` or `styles.css`, so all five get it. `tests/report.test.mjs` fails when a class has no
  rule or a rule has no use, in either builder.
- **Platform facts live in one place.** `shared/platforms/<platform>.md` says what's true for every audit. A skill's own
  `references/<platform>.md` has only what that audit adds. A fact about one client goes in that client's repo.
- **A skill reads a file only when its SKILL.md gives the path.** `${CLAUDE_PLUGIN_ROOT}`, `${CLAUDE_SKILL_DIR}`, and
  `${user_config.*}` are filled in only in a SKILL.md's body. In a reference file they're labels, and they aren't set in the
  Bash tool's environment.
- **Settings can't reach scripts** unless SKILL.md passes them as arguments. Credentials therefore stay out of `userConfig`:
  BrowserStack's are in a file, and `CRUX_API_KEY` is an environment variable.
- **The plugin folder is read-only once it's installed.** Packages go in `~/.cache/claudit/`, and everything an audit writes
  goes in the audits folder.
- `browser-audit` writes `qa-sheet-browsers.json` in the shape `qa-sheet` takes as `browsers`. Change both together.
- `cadgentic` is optional. Name its skills only with "when it's installed."

## Scripts that run in a page

They're pasted into `javascript_tool` (`*-probe.js`, `focus-recorder.js`, `dialog-check.js`, `inp-recorder.js`,
`client-logo.js`, `geo-override.js`), or sent through Selenium (`browser-audit/scripts/lib/{probe,discover-page}.mjs`).

- A pasted script has no imports and ends in an expression, which is what the call returns.
- Blocks marked as shared are copied byte for byte between scripts, because a pasted script can't import. A test compares
  them. Copy a change; don't retype it.
- Return objects, not JSON strings. `javascript_tool` blocks a whole string when any part of it looks like a token: a query
  string, or three dot-separated parts like a hostname, `div.card.open`, or `1.4.3`. Write dots as `[.]`.
- An evaluation times out at 45 seconds and freezes the tab. Keep loops bounded and reuse the cached layout reads.
- The tab is usually in the background: `requestAnimationFrame` stalls, smooth scrolling stalls, `:focus-visible` never
  matches, and no interaction timing is recorded. Performance numbers from a hidden tab are fiction, so those probes say
  so in words instead of returning an empty result that looks healthy.
- The accessibility probe scrolls first, to load lazy content. The performance load probe must never scroll or click,
  because LCP stops at the first interaction and scrolling adds layout shift.
- A check with a blind spot returns a note about it, and filtered third-party results are returned under their own key.
  Nothing is dropped without saying so.
- Functions in the browser audit's two page modules are turned into strings and joined, so they can't use imports, Node, or
  each other's names unless both are in the same list. They run on real phones, where an in-page `fetch` fails.

## Rules the audits keep

- What was measured on real visitors or in the real account decides. Lab runs and code explain it.
- A failed request prints ERROR and exits 3. It's never reported as a clean result or as missing data.
- The report's gauge scales are fixed, so two clients' reports can be compared. Don't adjust one to fit a number.
- Audits change nothing: no orders, no forms that create a record, no saving in an admin, no typed passwords or codes, and
  no way around a site's bot protection.
- BrowserStack sessions cost minutes. Test changes with `debug-desktop`, `debug-phone`, and `mac-safari`, and start a paid
  session only for code that runs nowhere else.
- `selenium-webdriver` stays on 4.46, the last release that supports Node 20.
- BrowserStack's session links carry access tokens, so they appear only in the local `report.html`.

## Docs and releases

- Each skill has a `README.md` for people. The root README is only the install, the basics, and a line per skill. A change to
  what a skill does or takes goes in its README too.
- Bump `version` in `plugin.json` for any change users should get. Installed copies stay on the old version until it changes.
