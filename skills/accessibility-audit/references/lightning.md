# Lightning, for the accessibility audit

What only this audit needs. The shared Lightning file covers recognizing the platform, the live build, the pages, the
scope, and the fix phase.

## Reading the probe

Handlers land in `byVia` as `react`, and only once React has attached them, so wait for hydration. The few
components that bind with `addEventListener` stay invisible. In the account and listing tables, check the header
cells, the sort controls, and `aria-sort`.

## Probe settings

- Add the site's SaaS widgets to `IGNORE`.
- The consent banner is first-party: audit it once before adding it to `POPUPS`.
- Wait for hydration after every navigation. The server-rendered markup arrives before React attaches its handlers, and `byVia` only counts `react` once it has.

## Keyboard pass

The Headless UI dialogs and menus (cart drawer, mobile menu, account dropdown, filter panels): focus moves in, Escape closes, focus returns. The data-table listings: sort controls reachable and their state announced. The product image lightbox.

## Static review

- Pathspec: `laravel/resources/js laravel/resources/css laravel/resources/views`, minus any component folders the project marks deprecated. Add `laravel/routes` for the page inventory.
- Never a broad `magento/`: it tracks core library files, and the Magento modules in the repo are back-office code.
- Platform notes for the subagent: `onClick` on a `div` or `span`; Headless UI components used without their label or description parts; client-only branches (lazy components behind a client-only wrapper) that server rendering never produces; empty and error states of the cart, quote, and checkout; account pages with no orders.
