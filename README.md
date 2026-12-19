# Claudit

Claudit is the Cadence Labs team's Claude Code plugin for auditing client sites. Give it a URL and it checks the live site for accessibility, speed, SEO, analytics, or browser differences and then publishes a report the client can read. All five reports share one layout and one set of rules so they read like one team's work no matter who ran them. It also builds the QA sheets clients work through before a launch.

## Install

You need Claude Code 2.1.334 or later, Node 20.12 or later, and Chrome with the [Claude in Chrome](https://claude.ai/chrome) extension. Run this in a terminal:

```sh
claude plugin install claudit --marketplace madisonjmeredith/claudit
```

Then, in Claude Code:

1. Run `/plugin`, open the Marketplaces tab, pick `claudit`, and turn on auto-update. Claude Code doesn't update plugins from outside Anthropic until you do.
2. Run `/claudit:setup`. It checks what each audit needs on your machine and walks you through anything that's missing.

## Running an audit

Type the audit's name and the site's address:

```text
/claudit:seo-audit https://www.example.test
```

Run it from the client's repo when you have one because each audit also reads the code to find where a problem comes from. If no other skill of yours has the same name, `/seo-audit` works too.

An audit ends with a link to the report. The page is private to you until you share it from its Share menu. Ask for a fix plan afterward if you're the one fixing things.

## Skills

- [`/accessibility-audit`](skills/accessibility-audit/README.md) checks a site against WCAG 2.2 A and AA.
- [`/analytics-audit`](skills/analytics-audit/README.md) checks whether GA4 and Tag Manager record what really happens, starting with sales.
- [`/browser-audit`](skills/browser-audit/README.md) compares a site's pages across real browsers and devices.
- [`/performance-audit`](skills/performance-audit/README.md) explains a site's Core Web Vitals and what to do about them.
- [`/seo-audit`](skills/seo-audit/README.md) checks what search engines are given, page by page.
- [`/qa-sheet`](skills/qa-sheet/README.md) builds the testing checklist a client signs off before launch.
- [`/setup`](skills/setup/README.md) gets your machine ready for all of the above.

The audits run only when you type their names. Claude won't start one on its own.

## What an audit does to a site

An audit only reads. It never places an order, sends a form that creates a record, saves anything in an admin, or types a password. It does leave two traces: (1) its page views show up in the site's analytics, and (2) some audits add an item to a cart. If bot protection stops a check, the report says the check didn't run.

## Where the files go

Every audit keeps its notes, data, and report draft in `~/Web/cadencelabs/audits`, in a folder per client. All of that is client data. Keep the folder out of any repo. To move it, run `/plugin configure claudit@claudit`, which shows every setting with a description:

- The audits folder
- A voice skill, if you have one that writes in your own voice (the report rules still win where the two disagree)
- The Google sign-in file the analytics audit uses
