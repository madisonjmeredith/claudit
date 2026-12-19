# Discovery on Shopify

Three sources, all read-only. Run them side by side.

## 1. The theme repo

The theme says what's switched on, not just what's available. A section file nobody references isn't in use, so work from the JSON outward. This is broad reading; hand it to an `Explore` subagent with the brief below, and keep the conclusions.

> Read-only inventory of a Shopify theme for a client QA checklist. Repo: `<path>`. Base theme: `<name and version, from config/settings_schema.json>`. Work from the JSON outward: `templates/*.json`, `templates/customers/*`, `sections/*-group.json`, and the `current` block of `config/settings_data.json`, then into the sections, snippets, and blocks they reference. A section file that nothing references is not in use. Report, with file paths:
>
> 1. Every template and alternate (`product.*`, `collection.*`, `page.*`, `index`, `cart`, `search`, `blog`, `article`, `404`, `gift_card`, `customers/*`): the sections it renders, in order, and what distinguishes each alternate.
> 2. Header, footer, and popup groups: announcement bar messages and links, menus by handle, header buttons, newsletter forms, popups (enabled or not, delay, offer text), country or currency selectors.
> 3. Product page: option picker type, app blocks (`shopify://apps/...`), quantity, media (zoom, video, 3D), tabs and their content sources, badges and messages with the rule behind each (tag, metafield, weight), Buy It Now or dynamic checkout, pickup availability, recommendations, reviews.
> 4. Collections and search: filters (on, sidebar or drawer, types), sorting, pagination or infinite scroll, quick view or quick add, swatches on cards, subcollection displays, predictive search.
> 5. Cart: drawer or page, notes, terms checkbox, upsells, free-shipping bar, what renders below the cart.
> 6. Every form in use (`{% form %}` and app-embedded forms in page content) and where it appears.
> 7. Apps and scripts: app embeds in `settings_data.json`, app blocks in templates, anything custom in `layout/theme.liquid`, and every analytics event the theme pushes (name, file:line, trigger).
> 8. Custom work: files that aren't stock for the base theme. `git log --oneline | grep -oE '\[[A-Z]+-[0-9]+\]' | sort -u` lists ticket tags; summarize what each ticket changed in a line.
> 9. Anything that looks broken or half-configured: a template referencing a missing section, an empty app block, a section with no collection picked, demo copy left in template JSON or schema defaults (testimonials, FAQ answers, slide text, "Example product").
>
> Mark each claim as verified in JSON or settings, or inferred from section code. Under 1,500 words; conclusions, not file dumps.

Also read the project's `CLAUDE.md` and the project memory: they often name the integration branch, the preview theme, and features already built.

## 2. The store's data

`store-inventory <store> --out <sheet>/inventory` runs from the theme repo and prints:

- the shop's name, domain, currency, and plan, and every theme with its role and ID
- published products by product template, with sample handles, and a flag when a product's template suffix has no template file (Shopify silently falls back to the default)
- option names, the most common tags, gift cards, subscription products, sale items, and tracked items that are sold out
- collections by template, with the same missing-template flag, plus empty collections
- pages, with template and visibility, and each menu's top-level items

It uses `shopify store execute` and is read-only. An access or scope error means the store's CLI sign-in is missing a permission, which the error names. The user renews it with `shopify store auth`, with every scope the store needs, because a new sign-in replaces the old list.

Use the output to:

- **Pick one test product per product template**, a typical one with options and images, and name them in the sheet.
- **Find the tags and fields the theme keys on.** The theme inventory says which tags drive badges or messages; the tag counts say how many products carry them, and products with none get no message. Both belong on the sheet: a frontend row to check the message and a Backend row explaining the tag.
- **Spot data problems for the internal sheet**, not the client rows: a missing template, an option name with a typo, a variant priced wrong, empty collections in a menu.

## 3. The preview storefront

`preview-crawl <store>.myshopify.com --theme <theme id> --out <sheet>/crawl.json` loads the home page through the preview theme, then every same-site link on it, plus collections, search, cart, account, policies, and a missing page. It stops if the page renders a different theme than the one asked for. It prints:

- storefront apps it recognizes from script hosts, and the unrecognized hosts, which are often apps too
- tag IDs in the page source (GA4 and Ads)
- any link that doesn't return 200, collection pages with no products, pages with forms (Shopify forms and app forms), and placeholder or demo content and empty links

It waits 0.35 seconds between requests. For a store with hundreds of menu links, `--max 300` (the default) can take a few minutes. Run it in the background and keep working.

The preview link redirects from the `myshopify.com` domain to the store's own domain and keeps the preview in a cookie, so the crawl only works from its first request onward. `pb=0` hides Shopify's preview bar, which otherwise covers the bottom of phone screens; the sheet's preview link should carry it.

A store behind a storefront password can't be crawled this way; have the user enter the password in the browser and work there instead, or skip the crawl and lean on the theme inventory.

Read the menu labels from the crawl's page records (`label`) and use them verbatim in rows.

### What the crawl can't see

It reads server HTML. Things that only appear after scripts run (app widgets, popups, swatches an app draws, the cart drawer) need the browser. When a row depends on one, look at that page once in the DevTools MCP or Claude in Chrome before writing the row. Then write the row from what you saw, not from what the app's marketing says it does.

## Feature to rows

When discovery finds one of these, add the rows (wording guidance is in `shopify-rows.md`):

| Found | Rows to add |
|---|---|
| More than one product template in use | A note naming one test product per template, and a row per option style (swatches, buttons, dropdown) |
| An options app (Infinite Options, Product Customizer, Bold Options) | Each choice it adds, required choices, choices shown in the cart and the order, and any add-on charge "added once" |
| Tag- or field-driven messages (lead times, badges, free shipping) | A frontend row per message with its rule; a Backend row explaining the tags |
| Quote, contact, or wholesale forms (HulkApps, Shopify Forms, others) | One row per form ("reaches the right inbox"); an Apps row for where notifications go; a GA4 row per tracked form event |
| Shipping protection (Route, Navidium) | A checkout row saying what it adds by default; an Apps row |
| Subscriptions (Recharge, Shopify Subscriptions) | Product page subscribe option and price; managing a subscription from the account |
| Gift cards | Product page amounts, redeeming at checkout |
| B2B, purchase orders, or wholesale | The PO or wholesale page; draft orders in the Backend |
| Markets, or currency and country selectors | Selector row; Markets settings row |
| Local pickup | Pickup availability on the product page; pickup at checkout |
| Reviews app | Reviews show; leaving a review |
| Quick view or quick add on | A collection row |
| Predictive search on | A search suggestions row |
| Popup with an offer | The popup row; the offer's discount in Discounts |
| GA4 or GTM in the page | The GA4 tab, trimmed to what the store sends, plus each custom event |

Anything discovery shows is broken or unfinished goes into the internal sheet as a finding (see SKILL.md), not into a softened client row. The client row stays a plain check ("Cart page: the products under 'Popular picks' are real products"); our finding says why it currently fails.

## Example sheets on a ticket

A ticket may link an earlier sheet to match. Read its tabs with `get_spreadsheet` and each tab in full with
`get_values`. Without a Sheets connector, Drive's `download_file_content` as `text/csv` gives the first tab. Skip any tab
called Logins.
