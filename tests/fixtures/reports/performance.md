---
audit: performance-audit
client: Example Outfitters
reviewed: January 5, 2027
build: Trailhead, the live theme
field: Phones, December 7, 2026, to January 3, 2027
dek: the live store, measured by what real visitors recorded and then taken apart page by page.
stat1: 4.3 s | Phone wait | How long a quarter of phone visits wait, or longer, for the main content | fix-1 | first
stat2: 568 KB | Review app | Downloaded on every page, including the ones with no reviews | fix-2 | next
---

### What visitors experience

Three quarters of visits were at least this good, and a quarter were worse.

- LCP: 4.31 s (lab 1850 ms). Most of that wait is one image downloading.
- INP: 168 ms
- CLS: 0.18 (lab 0.02)

### Where the wait goes

- Server response: 0.9 s
- Before the image is requested: 0.5 s
- Downloading it: 2.0 s
- Before it's drawn: 900 ms

Downloading the image is the longest stage, so that's the fix.

### What the page carries

- Your theme: 346 KB (own)
- Review app: 568 KB
- Chat: 1.1 MB

Scripts that don't report their size are left out.

### Fix first

1. [lcp] Serve the homepage image at the size it's shown. (theme) Phones download a 1.9 MB image to show it 390 pixels wide.
2. [lcp, weight] Load the review app only where reviews show. (app vendor) It loads on every page.

### Fix next

1. [cls] Reserve space for the promotion bar. (theme) It arrives a second late and pushes the page down 48 pixels.

### Your decisions

- Is the chat worth its weight? It's the heaviest thing on the page.

### How we checked

Real-visit numbers come from Chrome's public data on visits to the store.

---
Lab numbers are the median of three runs with nothing cached.
