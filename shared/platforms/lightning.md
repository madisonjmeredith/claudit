# Lightning

Lightning is a Laravel, Inertia, and React storefront over a Magento back office. Magento keeps the admin, the
catalog, and the orders; Laravel renders what shoppers see.

## Recognize it

- The probes report Inertia (`data-page`) and React, with no `requirejs` and no `magento <Vendor>/<theme>`.
- A plain Laravel and Inertia app looks the same from outside, so the repo settles it: Lightning has `magento/`
  and `laravel/` side by side.
- Some sites split by path, with only some routes on Laravel. A page with a `magento <Vendor>/<theme>` tell and
  no `data-page` is a Magento page: use `magento.md` for it, and record which half served each page.

## Audit the right build

Audit production, and confirm the branch you'll cite is the one deployed there. The client reloads itself when
the build version changes, so a tab left open across a deploy can switch builds mid-audit. Reload before each
page.

## Access

Account pages need a test customer; the user signs in. Checkout needs one item in the cart: load it up to the
final submit, then remove the item. Staging sits behind HTTP Basic Auth.

## Pages to audit

Home; listing pages, which may be sortable data tables; a product with its image lightbox; search results; the
cart and the quote cart; checkout; the account area (orders, quotes, returns, wishlist, saved payment methods);
the blog and a post; contact; 404; and the consent banner, once.

## Scope

- Everything shoppers touch is React under `laravel/resources/js`, cart and checkout included, and all of it is
  in scope.
- Payment fields and bot challenges (Braintree, PayPal, Affirm, Cloudflare Turnstile) are iframes. Their insides
  aren't ours; the labels and errors around them are.
- Content comes from Prismic slices and from Magento Page Builder HTML rendered into React. It's ours to edit.

## Code

- Custom code lives in `laravel/resources/js laravel/resources/css laravel/resources/views`, minus any folders
  the project marks deprecated. `laravel/routes` gives the page inventory.
- Never search all of `magento/`: it tracks core files, and its modules are back-office code.
- Wait for hydration after every navigation. The server's markup arrives before React attaches its handlers.

## Fix phase

- The build makes a client bundle and a server-rendering bundle, and a fix has to ship in both. Deploys restart
  the server-rendering process; hard-reload before re-verifying.
- Lint with `npm run types`, `npm run lint`, and `npm run format`.
- Strings are usually hardcoded in the TSX.

## Report

- Build label: "Build," with the site's name.
- "Not ours to fix": payment iframes, Turnstile, and SaaS widgets.
