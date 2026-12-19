# setup

`setup` checks what the audits need on your machine and walks you through whatever is missing.

```text
/claudit:setup
/claudit:setup analytics-audit
```

With an audit's name, it covers only that audit. Run it again whenever an audit stops because it can't sign in to something.

The accessibility audit needs nothing beyond the install. The others each want a little more:

| Audit | Also needs |
|---|---|
| SEO | You signed in to the store's admin in your own Chrome |
| Performance | The Chrome DevTools MCP server, and optionally a free Chrome UX Report API key |
| Analytics | The Chrome DevTools MCP server, `gcloud`, and the team's Google sign-in file |
| Browser | Your own BrowserStack username and access key, and Safari's "Allow remote automation" setting |
| QA sheet | Python 3, the Google Drive and Google Sheets connectors, and the Shopify CLI for a Shopify store |

It never asks for a password or a key in the chat. You put those in place yourself and it tells you where each one goes.
