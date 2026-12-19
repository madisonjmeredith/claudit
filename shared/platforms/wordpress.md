# WordPress

## Recognize it

- `wordpress <theme>` in the probes' `platform` list, once per theme folder the page loads assets from, so a
  child theme and its parent both show.
- `DIVI` or `elementorFrontend` means a page builder draws most of the content. `wc_add_to_cart_params` means
  WooCommerce.

## Audit the right build

Audit production. The theme folders in the tells have to match the repo's theme. Staging databases often lag
production, so page-builder content can differ even when the code matches.

## Access

Membership and wholesale stores send logged-out visitors to a login; the user signs in. WooCommerce account
pages need a test customer.

## Pages to audit

Home, a landing page built in the page builder, the blog, a post, a page with a form, search, and 404. With
WooCommerce: the shop and category pages, a product with variations or swatches, the cart, checkout up to Place
Order, My Account and its tabs, login, and registration. Order received can't be reached without an order.

## Scope

- The child theme and the team's own plugins are in scope, and so are WooCommerce templates the child theme
  overrides in its `woocommerce/` folder.
- Page-builder text, headings, images, and alt text live in the database. They're ours to edit in the admin.
- The builder's own module markup can be changed from the child theme, at the cost of following the vendor's
  updates, so it's usually the client's decision.
- Third-party plugin markup isn't ours unless the theme overrides its templates.

## Code

- Custom code lives in `wp-content/themes/<child> wp-content/plugins/<custom>`. Never the parent theme or
  third-party plugins wholesale.
- Hand edits to a parent theme or a third-party plugin are easy to miss. Projects often mark them with a
  comment tag; the project's `CLAUDE.md` usually names it.

## Fix phase

- There's often no build, and assets are cache-busted by file time. Purge the host's page cache, the page
  builder's generated CSS, and any object cache before re-verifying.
- Strings go through `__()` with the theme's or WooCommerce's text domain.
- Lint with `php -l` at least, and PHPCS with the WordPress standard where the project has it.

## Report

- Build label: "Theme," with the child theme's name.
- "Not ours to fix": third-party plugin markup and payment fields.
