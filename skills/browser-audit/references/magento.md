# Magento

The shared platform file covers telling Luma from Hyvä and what's in scope. This file is what
the browser audit adds.

## Settings

- `site` takes the store view's path when there is one, like `https://www.example.test/en`. Each store view with its own
  theme is its own client folder or its own run.
- Discovery reads the page type from the body's classes. It picks two categories from the header, one product per type it
  finds in them, the contact page, and the sign-in page. Add the types it didn't reach: bundle and grouped products lay
  out differently.
- The cart step clicks the real add to cart button. It uses a simple product when discovery found one, and otherwise
  picks the first option of everything a configurable product asks for.
- A staging site usually needs `QA_SITE_AUTH`. A local site on a `.test` address works in the two debug targets and
  `mac-safari`, but not on BrowserStack.

## What to look for

- **Pages on another theme.** Hyvä can fall back to Luma on some routes. The `other-theme` flag names the pages.
- **Cold caches.** After a deploy or a cache flush, the first load of each page is slow and can be captured half drawn.
  Load the pages once before a paid run.
- **Late content.** The minicart count, welcome message, and page messages load after the page. Give a page a `waitFor`
  when they matter there.
- **Page Builder content** is the usual cause of a page that's too wide on a phone: a fixed-width row, a table, or an
  embedded video.
- **Checkout isn't covered**, because it needs a form filled in. Say so in the report.
- Apple Pay and Google Pay buttons differ by browser on purpose.
