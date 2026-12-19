# Shopify

The shared platform file covers recognizing the theme and what's in scope. This file is what
the browser audit adds.

## Settings

- `site` is the `myshopify.com` domain, and `theme` is the ID under test or `live`. `bs init` reads the ID from
  `shopify.theme.toml` (or `src/shopify.theme.toml`) in the current folder or `--repo`. When more than one theme matches
  the store it stops and asks. Test the one that will launch.
- `--admin` reads the store's product and collection templates through the Shopify CLI, so every layout in use gets a
  product page. Without it, products come from links on the storefront. If `shopify store execute` fails on a missing
  scope, tell the person which one; only they can grant it.
- Discovery picks one product per template suffix. When many products each have a suffix of their own, read the templates
  to see which share a layout, and keep one of each.
- The cart step adds through a `/cart/add?id=` page load, so it doesn't prove the add to cart button works.

## What to look for

- An options app draws its own controls. Give it a `selectors.option` and a `probe` entry, so a browser where it never
  loads shows up in the flags.
- A password-protected store needs `password` in the settings. The runner fills the field in by script, because some
  themes hide it behind a button.
- An empty menu or a blank section on an unpublished theme is often a menu or setting the client's store doesn't have.
- Express checkout buttons (Shop Pay, Apple Pay, Google Pay) differ by browser on purpose.
