---
audit: accessibility-audit
client: Example Outfitters
reviewed: January 5, 2027
build: Trailhead, the live theme
dek: the live store, checked page by page on a desktop, from the keyboard, and at phone width.
bundled: The cookie banner
---

### Level A

**Getting around without a mouse**

- Fixed: The mobile menu button works from the keyboard. (2.1.1) It looked like a button but wasn't one, so keyboard and switch users couldn't open navigation on a phone.
- The cart drawer leaves keyboard users behind. (2.4.3, 2.1.2) Opening it keeps focus on the page underneath, and Escape doesn't close it.
  Four controls in the drawer can't be reached at all:
  - the two quantity buttons
  - Remove
  - the discount field

**Content that moves on its own**

- Client decision: The homepage slideshow can't be paused. (2.2.2) It changes every 5 seconds.

### Level AA

**Text too faint to read**

- Sale button "Shop the sale": #ffffff on #e8a838, 2.08:1 (needs 4.5:1)
- Footer links "Returns": #767676 on #ffffff, 4.54:1 (needs 4.5:1) regular
- Homepage headline: 43.2% over a photo (needs 3:1)
- The price in the sticky bar disappears over light photos. (1.4.3) It has no background of its own.

**Things too small to tap**

- The color swatches are 18 by 18 pixels. (2.5.8) The minimum is 24 by 24.

### The cookie banner

- Accept and decline are both real buttons.

### Your decisions

- Should the slideshow stay? A still image would remove the problem and load faster.

### How we checked

We checked six kinds of page on January 5, 2027.

- The homepage, a collection, a product, the cart, search, and the 404 page.

### Checked and found fine

- Every image has a description.

### Not ours to fix

- The review widget's stars, which the app draws.

---
Checked against WCAG 2.2, Levels A and AA.
