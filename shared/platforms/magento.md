# Magento

Magento 2 storefronts run one of two frontends that behave differently: **Luma**, with every theme built on
`Magento/luma` or `Magento/blank`, and **Hyvä**.

## Recognize it

- The probes' `platform` list carries `magento <Vendor>/<theme>`, read from the static asset paths.
- **Luma:** `requirejs`, jQuery, and usually Knockout (`data-bind`).
- **Hyvä:** `hyva` and Alpine, with no `requirejs`. **Hyvä Checkout** adds Magewire's `wire:id` on the checkout.
- In the repo, `app/design/frontend/<Vendor>/<theme>/theme.xml` names the parent theme.

## Audit the right build

- Audit production. The theme in the tell has to be the one the branch you'll cite deploys. When a rebuild sits
  on `main` while production still runs the old theme, audit production's theme, and the rebuild only when
  that's what was asked for.
- Hyvä can fall back to Luma on some routes, often checkout or an extension's pages. Read the tells per page.
- Full-page cache serves the anonymous page. The minicart, the welcome message, and page messages load
  afterward, so wait for the minicart before reading the header.

## Access

- Checkout needs a product in the cart: add one, load checkout up to Place Order, and remove it afterward.
- Account pages need a test customer; the user signs in.
- Order success can't be reached without placing an order, so it stays unchecked.
- A dev or staging site usually sits behind HTTP Basic Auth.

## Pages to audit

Home; a category with its filters, sort, and pager; search results; one product per type the catalog uses
(simple, configurable, bundle, grouped); the minicart and the cart; each checkout step; login, create account,
forgot password, and the account dashboard; wishlist and compare if enabled; a CMS page; the contact form;
newsletter signup; 404.

## Scope

- **Checkout, cart, and customer account are in scope.** The theme can override all of them.
- Payment fields are gateway iframes. What's inside them isn't ours; the labels and errors around them are.
- **Extension markup is ours to triage.** A module's templates can be overridden from the theme. A small
  override is a fix. One that means maintaining a copy of a template the vendor changes often is the client's
  decision.
- Page Builder and CMS block content is ours to edit in the admin.

## Code

- Custom code lives in `app/design/frontend/<Vendor> app/code/<Vendor>`, for the team's own namespaces.
  `app/code` often holds vendored modules too; the project's `CLAUDE.md` usually says which.
- Skip compiled output. Hyvä's `web/css/styles.css` is generated from `web/tailwind`.

## Fix phase

- **Rebuild before re-verifying, or you're measuring old CSS.** Luma compiles LESS; Hyvä builds Tailwind with
  `npm run build` in `web/tailwind`. Then clear `pub/static/frontend/<Vendor>` and `var/view_preprocessed`, or
  redeploy static content, and flush the cache. The project's own docs own the exact commands.
- Override a template by copying it into the theme at the same module path. Say in the pull request that the
  copy now has to follow the vendor's upgrades.
- Strings go through `__()` and live in the theme's `i18n/*.csv`.
- Lint with `phpcs --standard=Magento2`.

## Report

- Build label: "Theme," with the theme's name, and its frontend when that helps ("Trailhead, on Hyvä").
- "Not ours to fix": SaaS widgets and payment iframes. Extension markup is a fix or a decision.
