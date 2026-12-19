# The report

What every audit's report has in common. Each skill's SKILL.md adds what only its own report needs: what to
rank by, its kinds, its bars or gauges.

**The deliverable is a published page, every time.** Don't ask whether to publish; publish and hand over the
link. The page stays private until someone shares it.

The words live in one Markdown draft. `shared/report/build-report.mjs` turns it into the page, so a change is
an edit to the draft and a rebuild, never an edit to the HTML. If the client's repo keeps docs in version
control, its `docs/` gets a copy of the draft too.

## Whose voice

The calling skill names the voice skill from the plugin's settings. When one is set and it's in the
available-skills list, give it `findings-raw.md`, the scope, what couldn't be checked, and these rules, ask for
its form for repo text if it has several, and use the draft it hands back without pausing for review. Where it
and these rules disagree, these rules win. The report speaks as the team, so it says "we," never "I."

When none is set, write the draft yourself in a plain voice; these rules are the whole brief.

Either way, the report is in American English.

## Who it's for

The person who owns the site, and whoever writes its pages. They know their business, not ours.

- **No file paths, selectors, script output, rule ids, property names, or raw lists of URLs.** Those live in
  the working notes. An address the owner would recognize ("the blog post about spring planting") beats its
  path; give a path only when the owner needs it to find the page.
- **Say what a person can't do, or what it costs the store,** not what the code is missing. "Keyboard users
  can't open the menu on a phone" lands; "the trigger lacks a button role" doesn't.
- **Name the number that proves it,** and lead with the one the owner can check. Take every number from the
  working notes. Never soften one into "several" or "many," and never write one you didn't measure.
- **Keep bodies to about three sentences.** Use a second paragraph, or a short list instead of a long comma
  run, when an entry needs more.
- **Don't open with the problem that isn't there.** "The usual failure for a site like this isn't one here"
  is unsourced and repeats Checked and found fine. A cleared check gets its one line there.
- **No time estimates.** Not hours, not ranges, not sizes. Rank by effect, and name a risk in words when
  there is one.
- **Tense follows the state of the work.** Before fixes, the problem is in the present tense. After they've
  shipped, the entry leads with how it works now and then says what was wrong.

Re-read each finding's mechanism before it earns an entry. A wrong one reads just as confident as a right one.
When a tool names a cause, get independent evidence for the cause or leave it out: the measurement is
evidence, the tool's explanation of it is a guess.

## Who does it

Every fix in a ranked report names an owner after its lead sentence, one of:

| Owner | Means |
|---|---|
| `theme` | The storefront theme's code |
| `site code` | The site's code, on a build that isn't a theme |
| `store admin` | A setting or content in the platform's admin that visitors won't notice changing |
| `Tag Manager` | The GTM container |
| `GA4 settings` | The GA4 property's settings |
| `app vendor` | An app or service's own settings or support |
| `client · approval` | We make it once the client approves: visible copy, deleting or merging a page |
| `client · GA4 settings` | A GA4 change only the client can make |
| `client · legal` | The client's counsel decides |

**We have admin access, so admin work is ours.** Content typed into the admin is never "Not ours to fix."
An invisible fix (alt text, an empty heading, a redirect) we just make. A change to words visitors read waits
for the client's approval. "Not ours to fix" is only for a third party's own markup or code, one line each,
with what it costs when that was measured.

## The shape

Front matter, then `###` sections in this order, spelled exactly. Leave out a section with nothing in it,
except How we checked.

1. **What visitors experience**, with **Where the wait goes** and **What the page carries** (performance only)
2. **Fix first**, then **Fix next** (or **Level A**, then **Level AA** in an accessibility report)
3. A bundled section, when the ticket carried something separate, like a consent tool. Front matter's
   `bundled:` gives its title.
4. **Your decisions**: calls only the client can make, each phrased as the question they have to answer. A
   fix that needs approval stays a fix.
5. **How we checked**: what was checked, how, and what couldn't be and why. Silence reads as checked.
6. **The numbers** (SEO and analytics only): the audit's bars
7. **Checked and found fine**: one line per check that passed. This is what stops a short list from reading
   as a shallow audit.
8. **Not ours to fix**
9. After a final `---`, the colophon: where the harder numbers came from, one line per paragraph

### Front matter

`audit` (the skill's name), `client`, `reviewed` (the date, month first), `dek` (what was checked, in words
that follow the client's name and a dash), and the fields the skill adds. `buildlabel` changes the build
field's label, which is "Theme" unless the platform file says otherwise.

Ranked reports also need `stat1` and `stat2`, the masthead's two headline measurements:

```
stat1: 310 | Broken-page visits | Visits from search last year to pages that now show an error | fix-1 | first
```

That's the value, a label of 18 characters or fewer so it fits one line, a note, the section it links to
(`fix-<n>`, `fix-first`, `fix-next`, `decisions`, `experience`, or `checked`), and how bad the number is:
`first` for a problem, `next` for short of healthy, `ok` for healthy. Pick the two numbers that say most about
the site. Never use a count of fixes; that's a number about the report. A third card counts the decisions.

### Entries

- A fix: `1. [kind] The lead, in the imperative. (owner) The problem and the number that proves it.` Fix next
  starts its list at 1 again; the page numbers straight through both. A fix that helps in two ways takes both
  kinds, `[lcp, cls]`. One fix often resolves several findings, and one entry says it better than three.
- Lines indented two spaces under an entry add a paragraph, or with `- ` a list item.
- A decision: `- The question? Why it matters.`
- `*Referral*` in asterisks becomes a chip, for a term the reader will see in their own tools.
- **After fixes**, start entries with `Fixed:`, `Partly fixed:`, or `Open:`. They become badges, and the
  heading counts "13 of 16 fixed." `Client decision:` marks an accessibility finding the client has to call.

The builder refuses a draft that breaks the shape and names every problem at once.

## Building it

1. Put the draft in the audit's folder and the client's logo in the output folder as `client-logo.svg`,
   `.png`, `.jpg`, or `.webp`. Use a file the user supplied, or run `shared/scripts/client-logo.js` on the
   homepage to find its address and fetch that with `curl -fsSL -o`. Run an SVG through `cadgentic:optimize`
   when it's installed. Look at the logo with Read before trusting it. When nothing usable turns up, the page
   names the client in text, which is fine.
2. Run the builder with the command in SKILL.md. It writes `index.html` and the logos into the output folder,
   then prints the title, the icon, and the files to publish.
3. Open the page in a browser and look at it once, at desktop and phone width, before publishing.

## Publishing it

Publish the folder with whichever publishing tool the session has:

- **`publish_files` from an artifacts server:** pass the `files` list the builder printed, with its title and
  icon.
- **The Artifact tool:** run the builder with `--fragment`, since that tool adds the page's skeleton itself,
  and pass the logos as `files` beside the page.
- **Neither:** say so and give the folder's path.

The house style is settled, so skip any design skill's search for a new look. To update a published report,
republish to the same link. Never put a page online that names a client's customers, or that carries a link
with a token in it.

## Keeping the working notes

The scratchpad doesn't outlast the session, and a fix plan needs what the report leaves out. SKILL.md gives the
audits folder. Work in `<audits folder>/<client>/<YYYY-MM-DD>-<audit>/` from the start, with a lowercase client
slug, and leave there:

- `findings-raw.md`
- the report's draft and its output folder
- the scripts' data files, and their printed output in `script-output/`

Never put any of it in the client's repo or in Claudit's. Raw saved responses stay in the scratchpad, because
they hold whole pages of client data. Tell the user where the notes went.

## From report to plan

When the ask includes fixing, plan first, and order the work the way the report ranks it. Work in an admin has
no commit, so list each change with where it lives. Code goes through the project's own workflow, with
`cadgentic:commit` and `cadgentic:pull-request` when they're installed. Re-verify each fix with the pass that
found it.
