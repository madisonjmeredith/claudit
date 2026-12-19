# performance-audit

`performance-audit` explains a site's Core Web Vitals: what real visitors get, why, and what would help.

```text
/claudit:performance-audit https://www.example.test
/claudit:performance-audit https://www.example.test ABC-123
```

It takes the site's address, a ticket or scope, the branch that deploys the site, and the client's logo. Give it the production address. A preview carries extra scripts, and a local server has no CDN, so neither says much about the real site.

## How it works

The numbers at the top of the report come from the Chrome UX Report, which is what Google measured on real visits over the last 28 days. Everything after that is there to explain them. The audit loads pages in Chrome to find what makes the largest element slow, what shifts, and what blocks, then clicks through the parts people use to find slow responses. A separate agent reads the repo for the causes.

A lab run is one machine on one connection, so its numbers never stand in for the real ones. When a site doesn't get enough traffic for Google to have data, the report says so.

Set `CRUX_API_KEY` if you run these often. Without it, the audit uses a public quota it shares with everyone else and that quota is often used up. [`setup`](../setup/README.md) explains how to get a key.
