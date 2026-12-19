# Starting rows for a Shopify sheet

Sections and rows to start from, kept to what a client can check themselves. `example-shopify.json` is a short finished
spec.

- **Drop** a row the store has no use for (no blog, no gift card, accounts turned off). An item the client can't find
  makes the rest of the sheet look careless.
- **Make each row specific** with what discovery found: the real menu names, collection names, button labels, and page
  addresses. "SHOP menu: every category opens the right page" beats "Navigation menu links."
- **Add rows** for each store-specific feature, using the map in `shopify-discovery.md`.

Rows marked *(if …)* belong only when that's true of the store. SKILL.md has the rules for wording. Words to avoid here:
section, block, template, snippet, metafield, app embed, and Liquid. In the backend group, write Shopify admin's own
labels the way the admin shows them ("Content > Menus," "Theme template").

## Frontend

### Before you start (notes, no checkboxes)

- Open this link first: `<preview URL>`. It switches your browser to the new design. Your customers keep seeing the current site until the new theme is published. *(if the theme isn't live yet; for a live theme, just name the site)*
- Anything you buy while previewing is a real order on your store. See "Payment methods" below before placing one.
- Check a box when an item looks right. If something is wrong, leave it unchecked and describe it under Issues Found, with the page address if you can.

### General appearance

- Home page: the main banner, and each banner button goes to the right page. Name the buttons.
- Home page: one row per notable section, by its heading on the page ("Shop by Category," "Best Sellers"). Group small ones into a single row.
- Announcement bar: each message and link. Name them.
- Header: logo, search, account icon, cart icon, and any header buttons. Name the buttons.
- Main menu: one row per top-level menu with a dropdown, by its label ("SHOP menu: every category and subcategory opens the right page"). Mention pictures if the menu has them.
- Menu links without dropdowns, listed by label.
- Footer: each column's links, contact details, social icons. Name the columns.
- Footer newsletter sign-up accepts an email address. *(if present)*
- Pop-up: what it says, that it appears once and closes, and that signing up delivers what it promises (a discount code, for example). *(if a popup is on)*
- Search: search for a product by name and confirm the results make sense. Add "Suggestions appear as you type" *(if predictive search is on)*.
- Country or currency selector changes prices and the currency shown. *(if Markets or selectors are on)*
- "Page not found" page: visit `<domain>/test-missing-page` and confirm it looks right.

### Category pages (collections)

- The main categories, listed by name: each has the right title, banner image, and description. Split into two rows if the menu has two families (shop by product, shop by activity).
- Subcategory tiles on category pages: right names, right pictures, each opens the right page. *(if the theme shows subcollections)*
- Special collections the client cares about (Sale, Clearance, New, Quick Ship) show the right products. Name them.
- Every product is in the categories you expect, and nothing is missing.
- Product cards: photo, name, and price are correct.
- Color dots under each product show that product's real colors. *(if swatches on cards)*
- Sale prices and "Sold Out" labels appear on the right products.
- Filters (name the filter types) narrow the products. *(if filtering is on)*
- Sorting reorders the products.
- Page numbers, or "Load more," at the bottom of long pages. Point to a collection big enough to have a page 2.
- Quick view or quick add opens and adds the right product. *(if on)*
- Clicking a product opens its product page.

### Product page

Pick one real product for each product template in use, and name them in a note row so the client tests the same ones.

- Photos: main photo, thumbnails, zoom, and video. *(video only if any product has one)*
- Product name, price, and sale price.
- Each kind of option the store uses, one row each: color swatches, size buttons, dropdowns. Say that choosing one updates the photo or price when it should.
- Store-specific choices and add-ons, one row each, with the price effect stated ("adds $75 once").
- "Add to Cart" asks the customer to finish their choices before it adds anything. *(if options are required)*
- Quantity box.
- Buy It Now or the express checkout buttons. *(if on)*
- Messages and badges driven by the product (lead time, free shipping, certifications, low stock), each with the rule that controls it.
- Tabs or expandable sections, by their names, and any downloads open.
- Related or recommended products.
- Reviews show, and a review can be left. *(if a reviews app)*
- Pickup availability shows for the right locations. *(if local pickup)*
- A sold-out product shows "Sold Out" and can't be added to the cart.
- Gift card: each amount can be chosen and costs what it says. *(if a gift card product)*
- Subscription options and their prices. *(if selling plans)*

### Shopping cart

- Add a product: the cart opens (or the cart page loads) and shows the item.
- The choices made on the product page are listed under each item. *(if options or add-ons)*
- Change the quantity.
- Remove a product.
- Subtotal is correct.
- Free-shipping progress bar, upsells, or gift wrap, each by name. *(if present)*
- Order notes or terms checkbox. *(if on)*
- Cart page (`<domain>/cart`): anything below the cart shows real products. *(if the cart page has recommendation sections)*
- "Check out" and "Continue shopping" buttons.

### Checkout

Checkout isn't part of the theme, but clients expect it on the sheet and a launch can still break it (apps, shipping rules).

- Contact and shipping address fields.
- Shipping methods and rates are what you expect. Suggest two contrasting products (one that ships free, one that doesn't) when the store has such rules.
- Checkout add-ons, such as shipping protection, appear the way you want. *(if an app adds one; say what it does by default)*
- Tax is calculated.
- A discount code applies and can be removed.
- A gift card code applies. *(if gift cards)*
- The order summary lists the items and the choices made.

### Payment methods

- Note: "Shopify admin > Settings > Payments shows which methods are turned on. The only way to test them is a real order: place one, check the items below, then refund it."
- One row per payment method the checkout offers (seen while reaching the payment step): card, Shop Pay, PayPal, express buttons.
- The "Thank you" page after ordering looks correct.
- The order confirmation email arrives and shows the choices made.
- The order in Shopify admin shows the choices and can be refunded.

### Customer accounts *(if accounts are on)*

- Create an account, and confirm the welcome email arrives.
- Sign in. (New customer accounts sign in with an emailed code, not a password; word the rows for whichever the store uses.)
- "Forgot password" sends a reset email, and the new password works. *(classic accounts only)*
- Account page shows past orders.
- Add, edit, and delete an address.

### Forms and email

- One row per form: quote forms, contact, wholesale applications, back-in-stock. "Send a test and confirm it reaches the right inbox."
- Any page that tells customers how to reach you (a PO or wholesale page): the instructions and email address are correct.
- Newsletter sign-up: the new subscriber appears in Shopify admin > Customers (or in the email app, if one is used).

### Content pages

- One row per group of pages from the menus and footer, listed by name (About, FAQ, policies, guides).
- Blog: the list of articles, and one full article. *(if a blog)*
- Policy links at the bottom of checkout: refund, shipping, privacy, and terms of service.

### Your own devices

- On a phone: home page, menu, a category page, a product page, and add to cart.
- On a tablet, if your customers use them.
- On the computer and browser you use every day.

## Backend (Shopify admin)

### Online Store

- Themes > the new theme > Customize: you can open the editor and change a home page section.
- Content > Menus: you can edit a link in the main menu (name it) and in the footer menus.
- Pages and Blog posts: you can create, edit, and publish.

### Products

- Each product uses the right layout. Explain the store's layouts in plain words and where the "Theme template" box is. *(if more than one product template is in use)*
- Tags or product fields that change what the product page shows, each with what it controls. *(if the theme keys on tags or metafields)*
- Each color has its own photo assigned where you have one. *(if variant images matter)*

### Collections

- Each collection's title, banner image, and description are filled in.
- Subcategories appear in the order you want. *(if subcollections are shown)*

### Apps

- One row per storefront app found, by its name and what to confirm ("HulkApps Form Builder: each quote form sends its notification to the right email address").
- Other apps that load on the storefront without visible use: each one is still needed and looks right on the new design.

### Orders

- A test order shows the customer's choices. *(if options or add-ons)*
- Fulfill the test order with a tracking number, and confirm the shipping email arrives.
- Refund the test order.
- Draft orders for purchase-order or wholesale customers. *(if the store takes POs or does B2B)*

### Discounts

- Each discount the theme promises (a pop-up offer, a banner code) exists and works at checkout.
- You can create and turn off a discount code.

### Settings

- Shipping and delivery: zones and rates.
- Taxes.
- Payments: the methods you want are turned on.
- Notifications: order and shipping emails show your logo and colors.
- Customer accounts: the sign-in method you want is turned on. *(if accounts are on)*
- Markets and domains: the countries, currencies, and domain you sell under. *(if more than one market or a domain change at launch)*

## GA4 tab *(if the store sends GA4)*

Shopify's own events, which fire through Shopify's Google channel or a custom pixel. Keep only the ones the store's setup sends, and add each custom event the theme or an app sends (a quote form's `generate_lead`, for example) with its trigger in plain words.

| Event | Trigger |
|---|---|
| `page_view` | Any page loads |
| `view_item_list` | A category page loads |
| `view_item` | A product page loads |
| `add_to_cart` | A product is added to the cart |
| `begin_checkout` | Checkout opens |
| `add_shipping_info` | A shipping method is chosen |
| `add_payment_info` | Payment details are entered |
| `purchase` | The "Thank you" page loads after an order |
| `search` | A search is run |
