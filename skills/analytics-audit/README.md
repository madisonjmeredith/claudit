# analytics-audit

`analytics-audit` checks whether GA4 and Google Tag Manager can be trusted, starting with whether every sale was counted once.

```text
/claudit:analytics-audit https://www.example.test
```

It takes the site's address, the GA4 property, an export of the store's orders, the branch that deploys the site, and the client's logo.

Ask the client for the order export early because it's the one input the audit can't get for itself. The audit reads it where it is and prints only totals and order numbers. It's customer data so delete it when you're done.

## Access

The audit signs in to Google as you with read-only permission, so it can't change anything. You need Viewer access to the GA4 property and Read access to the Tag Manager container. [`setup`](../setup/README.md) covers the one-time sign-in, which uses the team's own sign-in file because Google blocks the default one for these permissions.

## How it works

GA4 is compared with the store's orders, with what the Tag Manager container is set up to send, and with what the pages actually send. A finding is a place where two of those disagree. It also loads the site as a visitor from a region that requires consent to see what gets sent before anyone agrees to it.

A check that fails prints an error and goes in the report as unknown. It never turns into a clean result.
