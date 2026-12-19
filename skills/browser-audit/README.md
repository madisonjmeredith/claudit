# browser-audit

`browser-audit` takes screenshots of a site's important pages in real browsers and devices, lays them side by side, and reports what one browser gets wrong.

```text
/claudit:browser-audit https://www.example.test
/claudit:browser-audit example-outfitters live dry
```

It takes the site, a Shopify theme ID or `live`, a ticket, and how far to go:

- `dry` stops after a free run in Chrome on your Mac.
- `pilot` stops after the first two BrowserStack sessions.
- `rerun <run>` repeats an earlier run after fixes.
- `review <run>` picks up a run that already has its screenshots.

It works best on Shopify and Magento, where it can find the menu, the search, the product options, and the cart by itself. Any other site gets a basic version that covers the pages in the header, and you can add the rest to its settings.

## BrowserStack minutes

Phones, tablets, and Windows browsers run on BrowserStack under your own account, and sessions use up your plan's minutes. So everything that can be proved for free runs on your Mac first. You see the list of devices and an estimate before any paid session starts, and nothing starts until you agree. BrowserStack doesn't report how many minutes are left, so the skill keeps its own count of what it has used.

Safari on your Mac is free. It takes over a Safari window for a few minutes. Leave the Mac alone while it runs because a window on top of Safari keeps the site's menus from opening.

## What it leaves on the site

Each device that tests the cart adds one item to it. Nothing gets ordered and no form gets sent.

## Sites behind a login

For a staging site with HTTP Basic Auth, set `QA_SITE_AUTH=user:password` in your terminal before you start Claude Code. Safari won't accept an address with a sign-in in it so that browser gets left out. On BrowserStack the sign-in would show up in the session logs. Claude asks you before sending it there.

## Afterward

The published report shows the findings with their screenshots. A local `report.html` in the run's folder has everything else, including every screenshot and the session videos. Keep that one to yourself, because the video links carry BrowserStack access tokens. The run also saves its results in the shape [`qa-sheet`](../qa-sheet/README.md) uses for its cross-browser tab.
