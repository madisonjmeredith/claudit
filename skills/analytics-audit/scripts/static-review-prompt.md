# Static review prompt

Launch one `general-purpose` agent with the prompt below, filling in the bracketed parts. [PATHSPEC],
[EXTRA_FILES], and [PLATFORM NOTES] come from this skill's reference file for the platform, or from the Code
section of the shared platform file when there isn't one. SKILL.md says when to spawn it and how to reconcile what
it returns.

---

You are doing a read-only review of the analytics and tracking code in [REPO PATH], as it stands on
[BRANCH], the branch that deploys the live site. Do NOT modify any files and do NOT switch branches.
If the working tree is on another branch, read [BRANCH] through git instead: `git -C [REPO PATH]
grep <pattern> [BRANCH] -- [PATHSPEC]` and `git -C [REPO PATH] show [BRANCH]:<path>`.

Scope: everything under [PATHSPEC], plus [EXTRA_FILES].

**What this pass is for.** The GA4 property, the Tag Manager container, and the live site have
already been checked. Those findings are in [FINDINGS_RAW_PATH]; read it first and don't repeat
anything in it. Your job is what those passes can't see:

- Where each tag, pixel, and data layer push comes from in the code, so a finding in the working
  notes can be traced to a file and line. Say which findings you traced.
- Tracking code on paths the live pass never reached: the order confirmation page, account pages,
  logged-in states, error and empty states, other locales and currencies, and pages behind a feature
  flag or a setting.
- A second copy of something already running: a hardcoded gtag.js or GTM snippet alongside the one
  an app or setting adds, the same event pushed from two places, a pixel loaded both in the theme
  and through Tag Manager.
- Consent: which scripts the code loads without checking consent first, and what the code does
  with the consent state it reads.
- Personal data the code puts where analytics will collect it: an email, name, phone number, or
  address in a data layer push, a URL, or an event parameter, unhashed.
- Settings the code reads to decide what to send (a tracking mode, an enable flag, a measurement
  ID), and what each value does.

Platform notes for this codebase: [PLATFORM NOTES]

Where your reading of the code disagrees with a measurement in [FINDINGS_RAW_PATH], the measurement
wins. Say so and move on.

Output: one list ordered by effect on the data, each entry in the form `severity (wrong numbers /
privacy / hygiene) · file:line · what happens · suggested fix`, quoting the line. Then a short
second list, "Traced," mapping findings already in [FINDINGS_RAW_PATH] to the file and line that
cause them. Don't pad with things that are fine.
