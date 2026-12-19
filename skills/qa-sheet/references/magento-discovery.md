# Discovery on Magento and Lightning

Four sources, all read-only. The first three run side by side.

## 1. The code

Read the commit the test site runs, not whatever branch is checked out. Hand this to an `Explore` subagent with the paths filled in, and keep the conclusions.

> Read-only inventory of a Magento site, for a QA checklist the client (a store owner, not a developer) will work through before launch. Code: `<worktree>`. Stores: `<code, name, theme>` for each. Start with `<CLAUDE.md, environment docs, theme README>`, then work from what's switched on: enabled modules in `app/etc/config.php`, layout XML the active themes apply, and their templates. Code nothing references is not in use. `<How to read vendor code, if it isn't in the worktree.>` Run nothing that writes: no composer, setup, cache, config, or git commands that change state.
>
> Report, with file paths, separately for each store where they differ:
>
> 1. Header, menus, top bar, and footer: where each comes from (layout, template, CMS block, category tree), so we know what the client can edit.
> 2. Home page: its sections in order, and where each one's content is edited.
> 3. Category and search pages: filters, sorting, views, paging, subcategory displays, add to cart from a card, search suggestions, and anything custom (a vehicle or part finder, automatic categories).
> 4. Product page: option types, tabs and their sources, downloads, stock and shipping messages with the rule behind each, quotes, wish list, compare, reviews, suggestions, video.
> 5. Cart and checkout: which checkout it is, its steps, guest checkout, custom fields and messages, payment and shipping methods wired up, discount codes, saved cards.
> 6. Customer account: registration fields, menu links, anything custom.
> 7. Every form a shopper can submit: its page, its fields in brief, and where it sends.
> 8. Integrations (ERP, tax, shipping, payments, email, analytics, CAPTCHA): what each does for a shopper or an admin user, and which are off on the test site, with the source for that claim.
> 9. Admin screens the client would use, by menu path exactly as the admin shows it, with a line on what they do there.
> 10. Analytics events: name and trigger.
> 11. What each ticket in the git log changed, a line each, for this project only.
> 12. Anything that looks broken, unfinished, or half-configured: demo copy, TODOs, open questions in the docs, features the old site had that are missing here.
>
> Mark each claim as verified in code or config, or inferred. Quote labels exactly. Under 2,000 words; conclusions, not file dumps. Leave out any password, key, or token you come across.

For **Lightning**, point it at `laravel/` for the storefront (routes, page components, checkout) and `magento/` for the catalog, admin, and modules, and say that content pages come from Prismic. The catch-all route serves category, product, and content pages.

## 2. The data

`site-inventory.php`, in this skill's `scripts` folder, runs inside Magento on standard input, so nothing is copied to the project. From the Docker stack's directory (the one with `bin/`):

```sh
bin/clinotty php < <scripts>/site-inventory.php > <sheet>/inventory.txt
```

Lightning is the same: its `bin/clinotty` runs in the Magento container. If the stack is down, this step needs only `phpfpm`, `db`, and what they depend on (the cache, queue, and search containers). `bin/docker-compose start <services>` starts the ones that already exist without recreating them, and `stop` puts them back. Use the project's own start command if there are none yet. Another project's stack may hold the same ports. With no local copy, ask the user before running it on a server over SSH.

It only reads. A section that can't be read says "unavailable" and the rest carry on.

On Lightning, trust it for products, categories, promotions, and admin screens, but not for what shoppers see. The Laravel storefront decides which features, sort options, and page sizes show, whatever the Magento settings say, and many content pages come from Prismic rather than the CMS pages it lists.

Use it to:

- **Pick the test products.** It gives an in-stock sample per kind of product and attribute set, plus ones on sale, with quantity pricing, and out of stock. Open each one before naming it.
- **Name things the way the client does:** category names, admin menu paths, payment and shipping titles.
- **Choose a discount code** that's running today, for a store it covers. A rule marked "applies to nobody" lost its customer groups when the copy was made, so its code is refused there (see "What the test site can't do").
- **Find what's off on this copy:** the "Settings locked" section, read with step 3 below.
- **Spot data problems for the internal sheet:** categories in the menu with no products, products priced at 0, a contact form that emails one of us, promotions from years ago still on.

The local database is a copy, often weeks old. Anything the sheet states as a fact about the test site (a price, a stock label, a page that exists) gets checked there.

## 3. The storefront

```sh
<scripts>/site-crawl https://<host>/ --out <sheet>/crawl-<store>.json \
  --path /<a product> --path /<a category> > <sheet>/crawl-<store>.txt
```

Run it once per store. `--path` adds a page and prints its headings and buttons: give it one product of each kind and a category with filters. For a site behind HTTP basic auth, set `QA_SITE_AUTH=user:password` for the command.

Crawl the test site if it allows it, otherwise the local copy. **If Cloudflare checks for bots on the test site, don't script it,** even if a request happens to get through: crawl locally and look at the test site in Claude in Chrome. The user's own browser usually passes; the DevTools browser doesn't, even when they drive it.

Read the labels from its link lists and use them word for word. Check "Not 200," "No heading, or next to no content," and "Placeholder images" before writing rows: each is either a finding or a gap in the local copy, and only the test site says which. A host under "Other hosts linked" that's the client's own live domain means a hard-coded link, which sends a tester off the test site without their noticing.

It reads the HTML the server sends. A storefront drawn in the browser gives it little; use the browser for those.

## 4. The test site in a browser

Use Claude in Chrome. Look, don't submit: no orders, no forms, no account sign-ups. Adding to the cart and opening checkout is fine on a test site.

A login on the test site is per domain: each store's address needs its own sign-in in Chrome. Never type it yourself. Ask the user to sign in to every store at the start, so the second one doesn't hold things up later.

- The home page, a category page, and each test product, on every store.
- The cart drawer, the cart page, and checkout up to the payment step: read the field labels, shipping methods, and payment methods off the page.
- **Everything a script fetches in the background**, by hand, because it can work locally and fail here: search suggestions (a product name and part of a SKU), the shipping estimate, a store locator's results. A login on the test site answers 401 to a request that doesn't send it, and the page just shows nothing. Check the failed requests before calling it a bug.
- **A map or other service with a key, on every store.** Google limits a key to the addresses on its list, so the dealer locator can work on one store and show "Oops! Something went wrong" on another. Find out whether the live address is on the list too.
- A product document on each store. Downloads saved in the admin as full web addresses open from the live site, even on the test site.
- The discount code the sheet will name, applied to a cart and removed.
- Every page the crawl flagged.
- Anything built since the local copy was made.

## What the test site can't do

Settings on a test site are switched off in two places: `app/etc/env.php` locks (the inventory prints them) and edits to the database (which look like ordinary settings). Lightning has a third: the storefront's own `.env`, read through `laravel/config/*.php`, which picks the mailer, the payment sandbox, the CAPTCHA, and the chat widget. Read the config files for the names of the switches, and look at the test site for their effect; don't print a server's `.env`. So "PayPal is off here" doesn't mean the store doesn't use PayPal. Find what the live site offers from, in order: the project's notes and environment docs, the tickets, the live site's own checkout in a browser (stop before placing an order), and then the user.

| | Where to look |
|---|---|
| Payments | Locked `payment/*/active` settings; the payment step on the test site; ticket comments about sandbox credentials |
| Email | `system/smtp/disable`; whether the mail module is off; forms whose recipient was replaced |
| Tax | The tax module's enabled setting (AvaTax, TaxJar), or Magento's own tax rules |
| Shipping rates | Locked `carriers/*/active`; which methods checkout offers |
| ERP and order feeds | The connector's enabled setting, and the project's notes |
| Analytics | The GA4 or GTM module's enabled setting; tag IDs in the page source |
| Customers | Whether the copy was stripped of accounts and orders |
| Existing discount codes | Whether the copy's rules kept their customer groups (the inventory says); try one in the cart |
| Search suggestions and other background requests | Whether the site's login blocks them (401 in the network list) |
| Files outside the repo (an online catalog, old PDFs) | The crawl's "Not 200" list against the project's launch plan |

Three more things to settle, because the sheet states them:

- **Whether a test order can be placed there.** Ticket comments often have a screenshot of one; check that the admin address in it is the test site's, not a local copy's.
- **Whether changes made on the test site survive launch.** Read the launch plan in the project's notes. If launch starts from a fresh copy of the live database, a client who tidies up content on the test site loses it, so a note says to keep making real changes on the live site.
- **Whether a gap is already in the launch plan.** If it is, it's a launch-day row and not a finding.

## Feature to rows

When discovery finds one of these, add the rows (wording guidance is in `magento-rows.md`):

| Found | Rows to add |
|---|---|
| Vehicle or part finder (fitment) | Choosing a vehicle; its effect on category, search, and product pages; saved vehicles; clearing it; a "fits your vehicle" message on a product that fits and one that doesn't; an admin row for editing fitment |
| Custom search | Suggestions; full and partial SKUs; a common misspelling; a search with no results |
| Automatic categories | An admin row for changing a category's rule and seeing its products change |
| Dealer or store locator | Search by ZIP code, the map, a location's details; an admin row for editing a location |
| Quotes (Amasty, Cart2Quote, a custom form) | Add to quote; send a request; where it arrives; answering it in the admin |
| Product attachments or downloads | Each type opens; an admin row for adding one |
| B2B: company accounts, purchase orders, customer group prices | Signing in as each kind of customer; their prices; paying on account |
| Reward points, gift cards, store credit | Balance in the account, using it in the cart and at checkout, the balance afterward |
| Subscriptions | Subscribe option and price, managing one from the account |
| ERP connection (SysPro, NAV, NetSuite) | Launch day: an order reaches it; prices and stock update from it |
| Custom checkout fields or messages | A row each, and that the answer shows on the order in the admin |
| Several stores on one install | The TEST ON column; each store's logo, contact details, and catalog; that a cart or account behaves as intended between them |
| Page Builder or Prismic content | An admin row for editing the home page |
| GA4 or GTM | The GA4 tab, with the events the code sends |
| An upgrade, not a redesign | Keep the rows, and say "works the way it does on your live site"; add a row per module that was replaced |

A thing that's broken or unfinished goes into the internal sheet as a finding, not into a softened client row. The client row stays a plain check.

## Example sheets on a ticket

A ticket may link an earlier sheet to match. Read its tabs with `get_spreadsheet` and each tab in full with `get_values`. Skip any tab called Logins.
