# Laravel

Laravel apps come on two frontends: Blade with Livewire and Alpine, or Inertia with React or Vue. Most are
applications behind a login rather than storefronts, so the page list and the scope change the most.

## Recognize it

- **Blade and Livewire:** `Livewire` and `wire:id` in the probes' `platform` list, usually with Alpine.
- **Inertia and React:** `data-page` and `react`.
- **Inertia and Vue:** `data-page` without `react`.
- Assets load from `/build/assets/`.
- A repo that also has `magento/` is Lightning: use `lightning.md`.

## Audit the right build

Production, signed in as a test account. The local copy (`https://<app>.test` under Herd) is for re-verifying a
fix before it ships. When `public/hot` exists there, assets come from the Vite dev server; note it. Apps that
route tenants by subdomain need a test tenant's URL.

## Access

Most pages sit behind a login, often with a verified email or a subscription too. Ask for a seeded test user,
which the README often explains how to make, and have the user sign in. Audit each role that sees different
screens.

## Pages to audit

The public pages; every auth page (login, register, forgot and reset password, email verification); each
dashboard; create and edit forms, submitted empty so the errors show and never with valid data; modals and
dropdowns; settings and profile; empty states; and the 403, 404, and, if one can be reached, 500 pages.

## Scope

- The app's own views and components are in scope, including starter-kit scaffolding (Breeze, Jetstream).
- Vendor-hosted screens are out unless the ticket asks: billing portals (Spark, Stripe) and admin panels (Nova,
  Filament). Name them in the report.

## Code

- Custom code lives in `resources/js resources/views resources/css lang`, plus `app/View` and `app/Livewire`.
  `routes` gives the page inventory.

## Fix phase

- `npm run build`, plus the server-rendering build if there is one, then `php artisan view:clear`, and
  `config:clear` if config changed.
- Strings live in the components or in `lang/`.
- Lint with whatever the project runs (Pint, Prettier, `tsc`).

## Report

- Build label: "Build," with the app's name.
- How we checked names the roles the audit signed in as.
- "Not ours to fix": hosted billing and admin panels, if they came up.
