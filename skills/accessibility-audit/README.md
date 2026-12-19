# accessibility-audit

`accessibility-audit` checks a live site against WCAG 2.2 A and AA and publishes a report for the person who owns the site.

```text
/claudit:accessibility-audit https://www.example.test
/claudit:accessibility-audit https://www.example.test ABC-123
```

It takes the site's address, a ticket or scope, the branch that deploys the site, and the client's logo. Only the address is required. The order doesn't matter.

## What it checks

1. An axe-core scan covers contrast, labels, names, and roles.
2. Its own checks on the same page cover what axe can't see, like a click handler on a plain `<div>`.
3. A keyboard walk opens menus, drawers, and dialogs to see where focus goes.
4. A second pass at phone width covers the mobile menu and anything else that only shows there.
5. A separate agent reads the repo for problems on pages the first four never reached.

It knows its way around Shopify, Magento, Lightning, Laravel, WordPress, and HubSpot. On anything else it asks where the custom code is.

## The report

Findings are grouped by Level A and Level AA instead of by priority because a client working toward conformance needs to see each level on its own. Decisions only the client can make get a section of their own. Third-party code nobody here can fix is listed at the end.

Checkout gets checked up to the Place Order button. The order confirmation page can't be reached without placing an order, so the report lists it as unchecked.
