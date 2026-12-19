# seo-audit

`seo-audit` checks the parts of SEO a development team can fix: crawling, redirects, canonicals, titles, headings, structured data, and links.

```text
/claudit:seo-audit https://www.example.test
/claudit:seo-audit https://www.example.test launched 9/23
```

It takes the site's address, a launch date, the branch that deploys the site, and the client's logo. Give it the date when the site was redesigned or moved in the last year or so because that turns on a pass that looks for old addresses that broke.

Sign in to the store's admin in your own Chrome first. The audit reads redirects, SEO fields, and search visits there, and it never saves anything.

## How it works

The audit crawls the site at two requests a second and reads the HTML the server sends, before any script runs. It compares that with the rendered page on one page of each type, then checks the structured data with Google's Rich Results Test. The ranked list of fixes leans on how many people arrive at each page from search.

It doesn't use Search Console, so it never says what Google has indexed or how a page ranks. Keyword research, content strategy, and backlinks aren't part of it either.
