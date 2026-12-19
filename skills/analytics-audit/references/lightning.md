# Lightning, for the analytics audit

What only this audit needs. The shared Lightning file covers recognizing the platform, the live build, the page
types, the scope, and the fix phase.

## How tracking gets onto the site

- **The app's own tracking library**, `laravel/resources/js/lib/tracking/`: GA4, Meta, Bing, Google
  Ads, and Klaviyo are loaded directly, not through Tag Manager. `window.__TRACKING_CONFIG__`
  (rendered in `resources/views/app.blade.php`) carries the IDs and switches to the browser.
- **Settings in the database**, `app/Settings/TrackingSettings.php`: `ga4_mode` is `client`,
  `hybrid`, `server`, or `off`. In `hybrid` and `server` the purchase (and quote requests) go to GA4
  through Measurement Protocol, so the browser never sends them. Find out the production value from
  the live page (does gtag load? does a purchase hit ever leave the browser?) or from the client.
- **A GTM container for marketing tags**, loaded by `gtm.ts` only after consent. It may be maintained
  by someone else and not readable by our login; run `gtm-container.mjs --published` then.
- **Cloudflare's "Google tag gateway"** can inject a container at the edge on every page, before the
  consent banner. `gtm.ts` warns about it. Check the live pages for a container that the code
  doesn't load.
- **Meta Conversions API** sends purchases server-side too.

## Pages and journeys

Home, a listing page, a product, search, the cart and the quote cart, checkout up to the final
submit (remove the item afterward), an account page. Inertia navigations don't reload the page, so
check that each route change sends exactly one page view.

## Orders export

Magento admin, Sales → Orders, export to CSV. There's no `order-reconcile.mjs` preset yet: add one to
`PLATFORMS` once the export's columns and GA4's `transaction_id` format are confirmed on a real
export.

## Static review

- Pathspec: `laravel/resources/js/lib/tracking laravel/resources/js/hooks laravel/resources/views laravel/app/Settings laravel/app/Services/Tracking laravel/app/Http/Controllers`.
- Platform notes for the subagent: which emitter sends each event in each `ga4_mode`; SPA page views
  on `router.on('navigate')`; `initConsentedProviders` and what it gates; server-side senders (the
  Measurement Protocol and Meta CAPI jobs) and what identifies the visitor they send for; project
  docs in `app/Mcp/Knowledge/` that may no longer match the code.

## Report

- A container someone else maintains goes in "Not ours to fix" with what it loads, unless the client asks us to
  take it on.
