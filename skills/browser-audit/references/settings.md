# The settings file

One JSON file per client, at `<audits folder>/<client>/browser/config.json`. `bs init` drafts it and you correct it.
`example-shopify.json` and `example-magento.json` in this folder are complete ones, for made-up stores.

## Top level

| Field | Required | Meaning |
|---|---|---|
| `name` | no | The client's name, for the report's title and BrowserStack's project. Defaults to the site's address. |
| `site` | yes | Where runs start: a full address, with a path when the site lives under one (`https://www.example.test/en`). On Shopify, the `myshopify.com` domain, which follows the redirect to the primary domain. Page paths are relative to it. |
| `platform` | yes | `shopify`, `magento`, or `site` for everything else. Sets the defaults for paths and selectors. |
| `theme` | Shopify only | The theme ID under test, or `"live"`. With an ID, every page load checks the theme, and a session stops at the first page on the wrong one. |
| `ticket` | no | A ticket key. Prefixes the BrowserStack build's name. |
| `password` | no | A Shopify storefront password. The file stays on this Mac. |
| `viewport` | no | Desktop inner size. Default `{ "width": 1440, "height": 800 }`. |
| `targets` | no | The devices this client normally runs, as a reminder. `bs run` still takes `--targets`. |
| `popup` | no | The newsletter or promo popup. See below. |
| `paths` | no | `results`, the search results address with `{query}` in it, and `cart`, the cart page. Shopify and Magento have defaults. Without `results`, the search step presses Enter. |
| `selectors` | no | How to open the menu, search, cart drawer, and product options. See below. |
| `probe` | no | Extra CSS selectors whose visible count the layout probe compares across browsers, such as an app's option container. |
| `pages` | yes | The steps, in order. See below. |

HTTP Basic Auth never goes in this file. Set `QA_SITE_AUTH=user:password` in the environment.

## Popup

```json
"popup": {
  "wait": 10,
  "open": ".modal--is-active",
  "close": ".modal--is-active .js-modal-close",
  "suppress": "document.cookie = 'newsletter-popup=opened; path=/'"
}
```

- `open`: a selector for the popup. It counts as open when a match is visible on screen.
- `close`: the close button. If clicking it doesn't work, the runner clicks it by script, then presses Escape, and notes
  it when the popup is still open.
- `wait`: seconds each session waits for the popup before its first screenshot, so it can't appear in the middle of a
  page. `0` turns popup handling off.
- `suppress`, optional: JavaScript run after every page load, for a popup that forgets it was closed.

The page with `"popup": true`, normally home, takes a screenshot of the popup as `<id>-popup` before closing it.

## Selectors

Each one is matched against visible elements only, and the runner uses the first visible match. A comma list works, so
one setting can cover a desktop button and a different phone button.

| Field | Used by | Meaning |
|---|---|---|
| `desktopMenu` | nav | Dropdown triggers in the desktop nav, hovered (tapped on touch devices) one at a time. Leave it out when the desktop header uses a menu button. If it also matches on phones, narrow it, or phones never open their drawer. |
| `menuButton` | nav | The menu button, used when no `desktopMenu` trigger is visible. |
| `menuOpen` | nav | The open drawer. Without it, or when it doesn't match, the runner accepts any large element that just appeared. |
| `menuExpand` | nav | A submenu toggle in the drawer, tapped for a second screenshot. |
| `searchButton` | search | Opens the search field. Leave it out when the field is always visible. |
| `searchInput` | search | The field. Default `input[type="search"], input[name="q"]`. |
| `addToCart` | cart | The add to cart button. Shopify doesn't need it, Magento has a default, and any other site needs it for a cart step. |
| `cartButton` | cart | The header's cart icon. A link straight to the cart page is fine; the runner notes there's no drawer. |
| `cartOpen` | cart | The open cart drawer. Optional, like `menuOpen`. |
| `option` | `pickOption` | Product options. Radios get their label clicked, a select gets an option chosen, and anything else is clicked. The defaults cover each platform's own options; an options app needs its own. |

Prefer selectors that survive an update: custom element names, IDs that aren't generated, and behavior classes over
styling classes.

## Pages

Each entry is one step. Every step has an `id` (lowercase letters, digits, hyphens; its screenshots are named after it),
a `label` for people, and optionally `"short": true`, which also runs it on short-tier devices. Full-tier devices run
every step.

| `type` | Fields | What it does |
|---|---|---|
| `page` (default) | `path`, `maxTiles` (12), `waitFor`, `waitSeconds` (10), `settle`, `popup`, `pickOption`, `option` | Loads the page, waits for `waitFor` to exist, waits `settle` more seconds, then scrolls and screenshots it from top to bottom. `pickOption: 2` then picks the third option and takes `<id>-option` and `<id>-option-top`. |
| `nav` | `path` ("/"), `maxMenus` (3) | Opens the desktop dropdowns or the menu drawer and screenshots each state. |
| `search` | `query`, `path` ("/"), `maxTiles` (4) | Opens search, types the query, screenshots the suggestions, then captures the results page. |
| `cart` | `product`, `variant`, `choose`, `drawer`, `maxTiles` (8) | Adds a product, opens the cart drawer and screenshots it (skip with `"drawer": false`), then captures the cart page. |

In a cart step, `product` is a handle on Shopify and a path starting with `/` everywhere else. `variant` is Shopify only;
without it the step uses the variant the product page selects, so remove it if that variant sells out. Elsewhere the step
clicks the real button. On Magento it first picks an option for each swatch, radio group, or select that needs one. On
any other site, list what to click first in `choose`.

`maxTiles` caps a page's screenshots. A longer page gets its top screens plus the footer, and the probe flags it as
truncated. Phones need more than desktop for the same page.

## Devices

| ID | Tier | Where |
|---|---|---|
| `win-chrome` | full | BrowserStack, Windows 11, latest Chrome. The desktop reference. |
| `mac-safari` | full | This Mac's Safari. Free. |
| `iphone` | full | BrowserStack, the newest iPhone on the newest iOS. The phone reference. |
| `galaxy` | full | BrowserStack, the newest Galaxy S on the newest Android, in Chrome. |
| `win-firefox`, `win-edge` | short | BrowserStack, Windows 11. |
| `iphone-prev` | short | BrowserStack, an iPhone on the previous iOS. |
| `ipad` | short | BrowserStack, the newest iPad, portrait. The tablet reference. |
| `debug-desktop`, `debug-phone` | full | Chrome on this Mac, at 1440px and emulating a 390px phone. For dry runs only; their sheets are grouped separately. |

Device names are looked up in BrowserStack's list on every run, so a new iPhone is picked up without a change here.
