# Magento, for the accessibility audit

What only this audit needs. The shared Magento file covers recognizing the platform, the live build, the pages, the
scope, and the fix phase.

## Reading the probe

Handlers land in `byVia` by frontend. On **Luma** they're `knockout`, `jquery`, and `jquery-delegated`; widgets
declared in `data-mage-init` or `text/x-magento-init` bind through jQuery. On **Hyvä** they're `attribute`, and so
are Hyvä Checkout's `wire:click` handlers.

## Probe settings

- Keep extension vendors out of `IGNORE` (see Scope). Add SaaS widgets the site loads, like reviews and chat, the usual way.
- `POPUPS`: newsletter-popup extensions and Klaviyo forms. Core's cookie-restriction notice is first-party theme markup, so audit it once on the first page before adding it.
- **CSP, unverified.** Magento 2.4.7 and later enforce restrict-mode CSP on checkout and payment pages. If the probe's axe fetch fails there, record the page as not scanned rather than clean, and fall back to the keyboard pass and the markup.

## Keyboard pass

On Luma, check each of these; they're where core markup tends to fail:

- the mobile menu toggle, which core renders as a `span` with a jQuery handler;
- the minicart dropdown: does focus move in, and does Escape close it and return focus;
- layered-navigation filter groups, which are collapsible widgets: are the headings operable, and do they expose their state;
- swatches on configurable products: can a size or color be chosen by keyboard, and is the choice announced;
- the product info tabs (details, reviews);
- quantity steppers, and the icon-only wishlist and compare links;
- checkout's step navigation, shipping-method radios, and Knockout's validation errors (announced, and tied to their field).

On Hyvä: the Alpine drawers (menu, cart, search), the mobile drill-down menu, and on Hyvä Checkout the Magewire steps and their validation.

## Static review

- Pathspec: `app/design/frontend/<Vendor> app/code/<Vendor>`, for the team's own namespaces. On Luma that takes in Knockout templates (`web/template/**/*.html`), `web/js`, and `requirejs-config.js`.
- Exclude compiled output: Hyvä's `web/css/styles.css` is generated from `web/tailwind`.
- `app/code` often holds vendored third-party modules too. The project's `CLAUDE.md` usually says which namespaces are vendor code; leave those out.
- A theme override of a core or extension template is a new file under the theme's module folder, so the pathspec command finds it.
- Platform notes for the subagent: `.phtml` branches with no fixture data (out-of-stock, the empty cart, logged-in blocks, customer-group pricing, quote flows); Knockout templates for checkout steps the live pass never reached; `data-bind="click: …"` on non-buttons; collapsible and dropdown widgets in `data-mage-init` on elements that aren't buttons; strings not wrapped in `__()`; on Hyvä, Alpine `x-show` / `x-if` states and Magewire components.
