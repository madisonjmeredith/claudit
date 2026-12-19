# Starting rows for a Magento or Lightning sheet

Sections and rows to start from, kept to what a client can check themselves. `example-magento.json` is a short finished
spec, for two stores on one install.

- **Drop** a row the site has no use for. "Not applicable" in a client's answers means we didn't look.
- **Make each row specific** with the real menu names, category names, button labels, and products from discovery. Name
  products with their SKUs, which Magento clients know.
- **Add rows** for each feature the site has, using the map in `magento-discovery.md`.

Rows marked *(if …)* belong only when that's true of the site. SKILL.md has the rules for wording. Words to avoid here:
PLP, PDP, CMS block, layered navigation, configurable, simple product, module, cache, index, and cron. Say category page,
product page, filters, "products with a size choice." In the backend group, use the admin's own menu paths, as
`site-inventory.php` prints them ("Content > Pages").

## Frontend

### Before you start (notes, no checkboxes)

- The test site's address, one per store. "This is a copy of your site. Nothing you do here changes your live site, and orders placed here aren't real." Say it only once step 3 confirms it.
- "We'll send you the login for the test site separately." *(if it has one)*
- Whether changes made here carry over at launch. If they don't: "Changes you make here won't carry over at launch, so keep making your real updates on the live site."
- What's switched off here, in a sentence: "Emails, live card payments, and sales tax are turned off on the test site, so those checks are in the Launch day section at the bottom."
- How to pay for a test order here.
- Test with these products so we all check the same things: one per kind of product, by name and SKU.
- Check a box when an item looks right. If something is wrong, leave it unchecked and describe it under Issues Found, with the page address if you can.

### General appearance

- Home page: the main banner, and each slide's button goes to the right page. Name the slides or buttons.
- Home page: one row per notable section, by its heading on the page. Group small ones.
- Top bar: phone numbers, links, and messages. Name them.
- Header: logo, search, account icon, and cart icon.
- Main menu: one row per menu that opens, by its label, listing what's in it (or "every category" when there are more than about a dozen).
- Menu links that don't open a menu, listed by label.
- Footer: each column's links, contact details, and social icons.
- Newsletter sign-up accepts an email address. *(if present)*
- Pop-up or cookie notice: what it says, and that it closes and stays closed. *(if present)*
- Search suggestions appear as you type a product name or a SKU, and open the right page. *(if on; launch day if the test site's login blocks them)*
- Search results: search for a product by name, by SKU, and by part of a SKU, and confirm the results make sense.
- "Page not found" page: visit `<domain>/test-missing-page` and confirm it looks right.
- Switching between stores, languages, or currencies. *(if shoppers can)*

### Category pages

- The main categories, by name: each has the right title, picture, and introduction. Split the row if the menu has families. *(drop "introduction" if no category has one)*
- Subcategory tiles or links: right names, right pictures, each opens the right page. *(if shown)*
- Special categories the client runs (Sale, Closeouts, New Arrivals, Best Sellers) show the right products. Name them.
- Every product is in the categories you expect, and nothing is missing.
- Product cards: photo, name, SKU, price, and stock label. List what the cards show.
- Filters narrow the products, and removing one brings them back. Name three or four filters and a category to try.
- Sorting, by the options it offers.
- Grid and list views. *(if both)*
- Number of products per page, and page numbers or "Load more." Point to a category big enough to have a page 2.
- "Add to Cart" from a category page adds the right product. *(if on the cards)*
- The trail of links at the top of the page (Home > Category) goes back to the right pages. *(if shown)*

### Product page

Name one real product for each kind the store sells, in a note row or the row itself.

- Photos: main photo, thumbnails, zoom, and video. *(video only if any product has one)*
- Product name, SKU, price, and sale price. Name a product that's on sale. *(if any)*
- Each kind of choice, one row each: size or color, custom options (what they ask and what they cost), sets sold together, downloads.
- Quantity pricing: the price breaks are right, and the cart uses them. *(if any product has them)*
- Stock message, for a product that's in stock and one that isn't.
- Quantity box and "Add to Cart."
- Tabs or sections, by their names, show the right content, and each download opens.
- "Add to Quote" or "Request a Quote." *(if present)*
- Wish list and Compare. *(if on)*
- Reviews show, and one can be left. *(if on)*
- Related products, "You may also like," or other suggestions, by their heading.
- Messages driven by the product (ships free, freight only, Prop 65, call for price), each with the rule behind it.
- A sold-out product says so and can't be added to the cart.

### Shopping cart

- Add a product: the cart opens (or a message appears) and shows the item. Say which the site does.
- The choices made on the product page are listed under each item. *(if products have choices)*
- Change the quantity, and remove a product.
- Apply a discount code and remove it. Name a code you've seen work on the test site. *(if codes are used)* If the existing ones don't work on the copy, have them use one they make in the Backend group, and add a launch-day row for their current codes.
- Shipping and tax estimate. *(if shown and it works on the test site)*
- Subtotal and total are correct.
- Suggested products under the cart, by their heading. *(if present)*
- "Proceed to Checkout" and any "Continue Shopping" button.

### Checkout

- Check out as a guest, and while signed in. *(guest only if it's allowed)*
- Contact and shipping address fields, including any the site adds (company, PO number, a delivery note).
- A different billing address.
- Shipping methods and prices are what you expect. Name the ones it offers. *(launch day if live rates are off)*
- A discount code applies and can be removed.
- The order summary lists the items, choices, shipping, and total.
- Gift messages, reward points, store credit, each by name. *(if on)*

### Payment methods

- Note: how to pay on the test site, and that live payments are in the Launch day section.
- One row per payment method that works on the test site.
- Saved cards: a card can be saved and used again. *(if on and it works there)*
- The "Thank you" page after ordering shows an order number and looks right.

### Customer accounts

- Create an account. *(welcome email goes to launch day if email is off)*
- Sign in and out.
- The account menu, by its labels: each page opens and looks right.
- Past orders: an order you placed while signed in is there, opens, and can be reordered. *(reorder if on)*
- Add, edit, and delete an address.
- Change your name, email, or password.
- Newsletter subscription can be turned on and off. *(if on)*
- "Track an Order" finds a guest order with its number, last name, and email. *(if linked anywhere)*

Existing customers' accounts and past orders usually aren't on a test copy. If so, say it in a note, and add a launch-day row for signing in with an existing account.

### Forms and email

- One row per form, by page: it can be filled out and sent, and the confirmation message appears. Where it's delivered is a launch-day row if email is off; otherwise say which inbox it should reach.

### Content pages

- One row per group of pages from the menus and footer, listed by name.
- Pages we rebuilt for this project get a row each.
- Dealer or store locator: searching by ZIP code lists the right locations, and the map shows them. *(if present)*
- Blog: the list of articles, and one full article. *(if a blog)*

### Your own devices

- On a phone: home page, menu, a category page with filters, a product page, add to cart, and checkout.
- On a tablet, if your customers use them.
- On the computer and browser you use every day.

## Backend (Magento admin)

The client signs in with their own admin account. Note the address only if it isn't secret; some projects hide it on purpose. If admin accounts weren't copied to the test site, say who creates them. On Lightning the admin is on its own address, apart from the storefront's.

### Orders

- The test orders are listed under Sales > Orders, with the right items, choices, and totals.
- Create an order for a customer from the admin. *(if their team takes phone orders)*
- Invoice an order, ship it with a tracking number, and refund it.
- What your team does with orders outside Magento still works: print, export, send to the ERP. *(launch day if the connection is off)*

### Products and categories

- Edit a product: change its description or price, save, and see the change on the site. Change it back.
- Add a product with photos, and put it in a category. Delete or disable it afterward.
- Edit a category's name, picture, or introduction, and change the order of its products. *(or the automatic category rules, if used)*
- Import or export a product spreadsheet. *(if their team does this)*
- Reviews: approve and delete one. *(if on)*

### Custom tools

One row per custom or third-party screen the client will use, by its menu path, saying what to do there and what should happen on the site. This is the section generic sheets never had.

### Content

- Content > Pages: edit a page and see the change. Name one that matters to them.
- Content > Blocks: the ones that hold things the client changes (footer links, a shipping notice), by title.
- The home page banner: change a slide or its link. *(say where; it differs on every site)*
- Prismic: edit and publish a page, and see the change on the site. Name one that matters, such as the home page or a policy page. *(Lightning; say whether the test site shares the live site's Prismic content, because then a published edit is live)*

### Customers and promotions

- Find a customer, edit their details, and change their group. *(groups only if used)*
- Create a discount code under Marketing > Cart Price Rules, use it on the site, and turn it off. Say which websites and customer groups to pick, because a rule with none applies to nobody.
- The promotions running now are the ones you want. List them by name; old ones add up.

### Reports

- The reports your team uses, by name. Skip the section if they don't use any.

## Launch day (can't be tested on the test site)

Start with a note: "These are turned off on the test site, so we'll check them together when the new site goes live. Leave them unchecked until then."

Include the ones step 3 found off, each naming the real service:

- Place a real order with a card, confirm the payment shows up in the processor's account, then refund it. One row per live payment method.
- Sales tax is charged where you expect. Name two states, one that's taxed and one that isn't.
- Live shipping rates from the carrier, by name.
- Emails arrive, look right, and come from the right address: order confirmation, shipping with tracking, new account, password reset. One row each.
- Each form reaches the right inbox, by form.
- Newsletter sign-ups reach the mailing list, by service.
- The order reaches the ERP or fulfillment system, by name.
- An existing customer can sign in with their current password and see their past orders.
- Anything else the copy can't do: current discount codes, search suggestions, a file that's added at launch.
- Analytics is recording visits and sales. *(drop if there's a GA4 tab)*

## GA4 tab *(if the site sends GA4)*

The events depend on the module. Take them from the code, not from this list, which is one site's:

| Event | Trigger |
|---|---|
| `view_item_list` | A category page loads |
| `select_item` | A product is opened from a category or search page |
| `view_item` | A product page loads |
| `add_to_cart`, `remove_from_cart` | An item is added or removed |
| `view_cart` | The cart page loads |
| `begin_checkout` | Checkout opens |
| `add_shipping_info`, `add_payment_info` | A shipping or payment method is chosen |
| `purchase` | The "Thank you" page loads |
| `search` | A search is run |
| `login`, `sign_up` | A customer signs in or registers |
| `add_to_wishlist` | An item is added to a wish list |
| `add_to_quote`, `view_quote`, `generate_lead` | Quote requests |
