# Shopify, for the analytics audit

What only this audit needs. The shared Shopify file covers recognizing the platform, the live build, the page
types, the scope, and the fix phase.

## How tracking gets onto the store

Five places, and an audit has to account for each:

1. **The theme**: snippets and `layout/theme.liquid`. Hardcoded vendor snippets here load outside
   Tag Manager, so GTM's consent settings never reach them.
2. **App embeds**: `config/settings_data.json` lists them under `current.blocks` with a
   `shopify://apps/...` type. Tracking apps (Elevar, Analyzify, Littledata) often own the data layer
   and load GTM themselves, so the theme may never mention GTM.
3. **Customer Events** (Settings → Customer events): app pixels and custom pixels. They run in
   sandboxed iframes, `web-pixel-sandbox-APP-<id>` and `web-pixel-sandbox-CUSTOM-<id>`. Page scripts
   can't read them and Claude in Chrome's network log doesn't see them; the DevTools MCP network log
   does. **Checkout can only be tracked from here.** A custom pixel that runs GA4 without setting
   `page_location` records the sandbox URL as the page: pass 1's pixel-sandbox check finds it and
   names the pixel ID, which matches the ID in Customer Events.
4. **Shopify's own sales-channel apps**: the Google & YouTube app sends to a GA4 property of its own
   choosing. Check the live hits for a second GA4 ID.
5. **Server-side**: tracking apps send purchases from Shopify's order webhooks. Orders reconciliation
   shows it: near-100% of `web` orders plus orders from other channels.

## Pages and journeys

Home, a collection, a product, the cart, search results, an account page, a blog article. Add to
cart once and load checkout up to the first step, then remove the item; never place an order. The
thank-you page stays unchecked live, and the report says so.

## Orders export

Orders → Export → the date range → "Plain CSV file." One row per line item; `order-reconcile.mjs
--platform shopify` groups them. GA4's `transaction_id` is usually the order `Name` (`#` stripped).
`Source` gives the channel:

- `web`: the online store checkout. A `Subscription First Order` tag marks a subscription's first order.
- `subscription_contract_checkout_one` and similar: subscription renewals, created on the server.
  They never reach the browser, so GA4 shouldn't have them.
- `shopify_draft_order`: orders created in the admin.
- Marketplace and app channels (`targetplus`, numeric app IDs): orders that never touched the store's
  checkout. If GA4 has them, a server-side sender isn't filtering by channel.

## Scope

- Checkout is Shopify's, and only Customer Events pixels reach it. Findings there are fixed in
  Customer Events or the tracking app, not the theme.
- App-managed tracking (Elevar and the like) is configured in the vendor's dashboard, so
  the owner is `app vendor`.
- `admin.shopify.com`, `*.myshopify.com`, and `*.shopifypreview.com` traffic is the store's own staff.

## Static review

- Pathspec: `layout snippets sections templates assets config/settings_data.json`.
- `EXTRA_FILES`: none by default.
- Platform notes for the subagent: vendor snippets rendered in `theme.liquid`'s head; app embed
  blocks in `settings_data.json` and whether they're disabled; `{% if %}` branches on templates the
  live pass didn't visit (`customers/*`, `page.*`); data layer pushes in theme JavaScript; consent
  checks through `window.Shopify.customerPrivacy` or the consent tool's API; a hardcoded GTM or gtag
  snippet alongside an app that also loads one.

## Fix phase

- Customer Events pixels and app settings are edited in the Shopify admin and have no commit; the plan lists
  them as changes for a person to make.
- Re-verify a custom-pixel fix with pass 1's sandbox check a day or two after it ships: the share of
  checkout events on sandbox pages should drop to zero.

## Report

- "Not ours to fix": the checkout's own markup, app vendors' code, and Shopify's own analytics
  (`monorail`).
