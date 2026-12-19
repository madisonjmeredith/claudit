---
name: qa-sheet
description: Build the QA testing sheet a client works through before a launch, redesign, or upgrade, as a Google Sheet tailored to what the site actually uses (Shopify, Magento, Lightning, or any other site), and on request our internal copy with findings filled in.
argument-hint: "[ticket key or URL] [test site URL | theme ID | live] [internal]"
user-invocable: true
disable-model-invocation: true
---

# QA sheet

Build the sheet a client uses to sign off a site before launch: a checklist they can work through themselves, with a
checkbox, a status that fills itself in, and room to describe issues.

There are two versions, built from the same spec:

- **The client sheet.** Blank, for the client to fill out.
- **The internal sheet.** The same rows with our QA results filled in: which passed, the issue, its priority, and who
  owns the fix, plus a cross-browser tab. It stays with us.

**Every row names something real**: the site's menus, its product layouts, its add-ons, its forms. A generic checklist
is what a client could find online, and they write "not applicable" down half of it. So most of the work is discovery,
and the scripts do the repetitive parts of it.

This skill builds sheets. It doesn't run the QA pass that fills the internal one, place orders, submit forms, change
settings, or post to a ticket.

Read these as you reach them:

| | Shopify | Magento, Lightning |
|---|---|---|
| Finding out what the site does | `shopify-discovery.md` | `magento-discovery.md` |
| The starting rows | `shopify-rows.md` | `magento-rows.md` |
| A finished spec | `example-shopify.json` | `example-magento.json` |

They're in `${CLAUDE_SKILL_DIR}/references/`, with `spec.md` for the spec format. The scripts are in
`${CLAUDE_SKILL_DIR}/scripts/`. `${CLAUDE_PLUGIN_ROOT}/shared/platforms/<platform>.md` covers recognizing the platform
and reaching the right build. For a site on anything else, see [Other sites](#other-sites).

Work in `${user_config.audits_folder}/<client>/<YYYY-MM-DD>-qa-sheet/`, called `<sheet>` below; expand a leading `~` to
the home folder. The spec stays there, so the internal sheet can reuse it weeks later.

## Inputs

All optional:

- **A ticket key or URL.** Fetch the ticket and its comments with the Jira tools, if they're connected. Read them for
  the client's name, anything they asked to have covered, and example sheets to match. If it has a parent epic, read
  the epic's tickets too: together they say what was built and what's still open.
- **What the client will test on**: a URL, a Shopify theme ID, or `live`.
- `internal`, to build the internal sheet.

## 1. Find the project and the site under test

- **Project:** the repo for the site. If the current directory isn't it, ask which one. Read its `CLAUDE.md`, any
  environments doc it points to, and the project memory.
- **Shopify:** the store is in `shopify.theme.toml`. A theme ID in the arguments wins. Otherwise use the theme the
  project's notes name for review, and ask if there's more than one it could be. The client's link is
  `https://<primary domain>/?preview_theme_id=<id>&pb=0` for an unpublished theme, or the primary domain for the live
  one. `pb=0` hides the preview bar, which covers the bottom of phone screens.
- **Everything else:** a URL in the arguments wins. Otherwise it's the review or staging site in the project's notes or
  the latest ticket comments. List every store on it. If it has a login, ask the user now to sign in to each store's
  address in Chrome. Never type it yourself.
- **What code it runs.** The local checkout is often on some other ticket's branch. Find the deployed branch and commit,
  read it from a temporary worktree in the scratchpad, and remove the worktree at the end.

## 2. Discover what the site uses

Follow the platform's discovery file. The code, the data, and the storefront are read-only and run side by side. Then
look in a browser at whatever only scripts draw (app swatches, popups, the cart drawer, checkout) before writing a row
about it.

Keep a list of everything that looks broken or unfinished: a placeholder section, a menu link that 404s, demo copy, a
form that emails one of us. These are findings for the internal sheet. Mention the serious ones when you report, even
when only the client sheet was asked for.

## 3. Work out what can't be tested there

**On a Shopify preview, everything is real.** It shares the live store's checkout, so an order placed there is an order,
and a form reaches the client's inbox. The sheet says so and tells the client how to test and refund.

**Any other test site is a copy** with its own database, where payments, tax, shipping rates, outgoing email, order feeds,
and analytics are often switched off on purpose. For each one, settle what the live site uses, what the test site does
instead, and how you know. Then:

- **It works on the test site:** a normal row. If it's in test mode, a note says how to use it, with a sandbox card
  number from the processor's own docs, never a real card.
- **It's off or replaced there:** the row goes in a launch-day group, worded for after launch. If something stands in for
  it, a normal row tests the order flow with the stand-in.
- **You can't tell:** ask the user. A client who can't pay because the card form is off reports a bug, and it costs
  everyone a round.

## 4. Write the spec

Start from the platform's rows file: drop what the site doesn't use, make each row name the site's real things, and add
rows for its features with the map in the discovery file. Save it as `<sheet>/spec.json`, in the format
`references/spec.md` gives.

- **Groups:** `Frontend`, then `Backend (Shopify admin)` or `Backend (Magento admin)`, then `Launch day (can't be tested
  on the test site)` when step 3 found any. Each group has its own completion percentage, so the first two can reach
  100% before launch.
- **`site` on every `test` row when the client tests more than one store or theme:** its short name, or `Both`. Order the
  rows so a tester can stay on one store: shared rows first in each section, then each store's own.
- **`brand`** comes from the design being launched, never from the platform's defaults.
- **`ga4`** only if the site sends GA4 events.

**How rows are written,** for a store owner rather than a developer:

- One thing to check per row, worded as what should be true: "The cart slides open and shows the item," not "Test the
  cart drawer."
- Name where to look: the page, the menu, the button, or a real product.
- No developer words. Use the admin's own labels and menu paths in the backend group.
- One or two lines per row. Detail goes in a short note row under the section heading.
- Leave out our own work: matching settings to production, indexing, redirects, performance.
- **Never put a password in the sheet,** not even the test site's. Write "We'll send you the login for the test site
  separately," and remind the user when you report.

## 5. Build

```sh
"${CLAUDE_SKILL_DIR}/scripts/build-sheet" <sheet>/spec.json
```

It writes `<title>.xlsx` beside the spec, plus `<title>.xlsx.b64` for the upload, and prints the checkbox rows for each
tab. Its first run needs Python 3 and sets up openpyxl in `~/.cache/claudit/`. A spec error names the row it's in.

Read the rows through once more as the client before uploading. Could they find this, and would they know what right
looks like?

## 6. Upload and turn on the checkboxes

Load the Google Drive and Sheets connector tools. If a `google-workspace` skill is available, read it first.

1. **Upload** with Drive's `create_file`: the printed `title`, `contentMimeType`
   `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`, the `.xlsx` as `base64Content` (a file reference
   if the tool offers one, otherwise the `.b64` file's contents, verbatim), and no `parentId`. It lands in the user's My
   Drive, private to them, and they share it.
2. **Checkboxes don't survive the conversion:** column A arrives as `TRUE` and `FALSE`. Get each tab's `sheetId` with
   `get_spreadsheet`, then send one `update_spreadsheet` call with a `setDataValidation` request per range the builder
   printed, condition type `BOOLEAN`. Row numbers in A1 ranges start at 1; `startRowIndex` starts at 0, and
   `endRowIndex` isn't included.

With no Drive connector, give the user the `.xlsx` to import with File > Import. With no Sheets connector, they select
column A and pick Insert > Checkbox.

## 7. Verify

Read the sheet back with the Sheets connector's `get_values`, or Drive's `download_file_content` as `text/csv`, which
holds the first tab only. Drive's `read_file_content` stops at about 90 rows. Check that:

- the number of `TRUE` and `FALSE` rows matches what the builder printed for each tab
- each group header shows a percentage, not a formula or an error
- in the client sheet, the example row's status reads `Done`

Then open it in Claude in Chrome, if that's connected, and look: checkboxes drawn, no clipped text, the brand colors
readable.

## 8. Clean up and report

Remove the worktree and close the tabs you opened. Stop a local stack only if you started it.

Link the sheet by its title, in the sentence that says what you did. Then cover:

- the test products the sheet names, what's in the launch-day group and why, and anything else left out on purpose
- what the user still has to do or send: the checkbox step, the test site login, admin logins, how to pay for a test
  order
- rows you expect to fail, with the ticket for each
- serious findings from discovery, and who each one belongs to

Give the Drive file ID too. Never trash or replace a sheet that's been shared; the client's answers are in it.

## The internal sheet

Built when the user asks for it or passes `internal`, after a QA pass. It's the client sheet's spec with results added.
Look for that spec in the client's audits folder first; otherwise rebuild it from steps 1 to 4, so both sheets share
the same rows.

On each `test` row the QA covered, add:

- `result`: `pass`, `fail`, or `skip`. A passed row arrives checked. `skip` means not checked, and its issue says why.
- `issue`: where it happens, what was expected, and what happened. "The canvas tote shows $48 and the cart charges $54."
- `priority`: `blocker` (fix before launch), `should-fix`, or `decide` (the client's call).
- `owner`: `Cadence Labs` for our work, or `Client` for store data, settings, apps, content, and third-party accounts.

When a finding has no matching row, add one in the right section, worded as a check like the others. A row nobody
checked gets no `result`; don't infer one. Cross-browser results go in `browsers`, which the browser audit
writes as `qa-sheet-browsers.json` in its run's folder. GA4 results go on the events.

A `test` row can carry a `client_note`, a line for the client about a finding they own. It adds a "Cadence Labs notes"
column to the *client* sheet, so use it only when the user asks for notes in the client's copy.

Build with `--internal`, then upload, verify, and report it the same way, as a separate file. The client's copy stays
clean.

## Other sites

For a site on neither Shopify nor Magento (WordPress, WooCommerce, a custom Laravel app), use `site-crawl`, have an
`Explore` subagent read the code for the same things the discovery file lists, and take the admin's menu labels from a
browser. Use the Magento rows that fit, and name the backend group after the admin the client uses.

## What has gone wrong before

- An order placed through a Shopify preview is real, and a form submission emails the client. The sheet tells the client
  how to test those. This skill never does either.
- Older sheets kept admin passwords in a Logins tab. Don't carry that over, and skip that tab when you read one.
- A sheet's price, stock label, or page came from a weeks-old local copy of the database. Check anything the sheet states
  as a fact on the test site itself.
