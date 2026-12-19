---
audit: analytics-audit
client: Example Outfitters
reviewed: January 5, 2027
property: Example GA4
container: Example web container
data: December 6, 2026, to January 2, 2027
dek: example.test's analytics, compared with the store's own orders.
stat1: 112% | Orders counted | Website orders in GA4 against the store's own count | fix-1 | first
stat2: 97.2% | Known sources | Visits GA4 can credit to a source | checked | ok
---

### Fix first

1. [sales] Stop counting subscription renewals as website sales. (Tag Manager) U.S. renewals are sent to GA4 as purchases, 214 of them in four weeks.
2. [privacy] Keep email addresses out of page addresses. (site code) 31 page addresses carried one. Turn on *data redaction* as a backstop.

### Fix next

1. [sources] Credit payment returns to the visit that started them. (client · GA4 settings) They show as *Referral* today.

### How we checked

We read the property, the container, and four weeks of orders.

### The numbers

- Website orders counted in GA4: over 112% (healthy at 85%)
- Visits with a known source: 97.2% (healthy at 95%)
- Triggers that fire a tag: 64% (healthy at 80%)

A share over 100% means some sales were counted twice.

---
The healthy marks on the bars are our own.
