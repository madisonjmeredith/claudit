# qa-sheet

`qa-sheet` builds the checklist a client works through before a launch, a redesign, or an upgrade. It's a Google Sheet with a checkbox, a status, and room for issues on every row.

```text
/claudit:qa-sheet ABC-123
/claudit:qa-sheet https://staging.example.test
/claudit:qa-sheet ABC-123 internal
```

It takes a ticket, the site the client will test on (an address, a Shopify theme ID, or `live`), and `internal` for our own copy. Run it from the client's repo.

## How it works

Every row names something the site really has, like its own menus, product layouts, and forms. Most of the work is finding those out from the code, the store's data, and the live pages. Shopify and Magento have scripts for that part, and Lightning sites follow the Magento steps. On anything else, Claude works from the pages and the code.

The sheet lands in your own Google Drive, and nobody else can see it until you share it.

## The internal copy

`internal` builds the same rows with our own QA results filled in: what passed, what didn't, who owns the fix, and a tab for browsers. It stays with us. The skill only builds the sheet, so run the QA first. [`browser-audit`](../browser-audit/README.md) writes the results for the browsers tab.
