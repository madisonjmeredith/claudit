# Findings, the reports, and videos

## findings.json

Write it in the run's folder after the review. `bs report` and `bs share` both check it, and name every problem at once.

```json
{
  "dek": "the new theme in eight browsers and devices, side by side.",
  "findings": [
    {
      "severity": "blocker",
      "title": "Product pages with a color menu are wider than the screen",
      "fix": "Keep the color menu inside its panel on phones.",
      "owner": "theme",
      "targets": ["iphone", "galaxy"],
      "where": "Products with a color menu",
      "detail": [
        "The menu is as wide as its longest color name, so the page runs past the screen and shoppers have to pan sideways.",
        "The store's other two product layouts aren't affected."
      ],
      "cause": "Nothing tells the menu it can be narrower than its text.",
      "technical": "`.variant-input-wrap` is a flex item with no `min-width: 0` (`assets/product-page.css`)",
      "evidence": [
        { "tile": "iphone/product-color-01", "caption": "The menu runs past the edge." },
        { "tile": "ipad/product-color-02", "crop": [0, 1000, 1640, 420], "caption": "It fits on a tablet." }
      ]
    }
  ],
  "alsoSeen": [{ "fix": "Make every phone menu link the same weight.", "owner": "theme", "detail": "One link is bold and the rest aren't." }],
  "decisions": [{ "question": "Should the promo bar show on phones?", "detail": "It takes a fifth of the first screen there." }],
  "matched": ["The four desktop browsers draw every page the same way."],
  "notOurs": ["The reviews widget loads its own font on Android."],
  "notes": ["We didn't check checkout or account pages."]
}
```

- `severity`: `blocker`, `should-fix`, or `low`, as `review.md` defines them. Blockers become the report's Fix first, and
  the rest its Fix next, in that order.
- `title`: the problem in a line. It names the finding in the local report and the QA sheet.
- `fix`: the entry's lead in the published report, in the imperative.
- `owner`: one from the table in the shared report rules.
- `targets`: every device ID it affects. This drives the QA sheet's rows and the count of clean browsers.
- `seenOn`, optional: replaces the list of device names above the entry.
- `detail`: a string, or a list of paragraphs. `cause`, optional, is for the owner too, in plain words; leave it out
  rather than guess.
- `technical` and `where`: for whoever does the fix. They show only in the local report, so file names and selectors go
  here and nowhere else.
- `evidence`: screenshots as `<device>/<shot>`, without `.jpg`. `crop` is `[x, y, width, height]` in that screenshot's
  pixels. The caption is prefixed with the device's name; `device` overrides it, and `alt` replaces the caption as the
  alternative text.
- `alsoSeen`: defects that show in every browser, each with a fix and an owner. `decisions`: calls only the client can
  make, as questions. `matched`: what came back clean. `notOurs`: a third party's own markup. `notes`: what wasn't covered
  and why, as sentences.

Crop out anything that names a customer before using a screenshot.

## The local report

`bs report` rebuilds `report.html`: the sessions with their video links, the findings, the probe's flags, and every
contact sheet. It stays on this Mac, because the video links carry access tokens.

It also writes `qa-sheet-browsers.json`, one row per device. A device with a `blocker` or `should-fix` finding fails, and
one whose session ended early is a skip. The `qa-sheet` skill takes these rows as `browsers` in its spec.

## The published report

`bs share` builds `share/index.html` with its images, and prints the title, the icon, and the files to publish. Follow the
shared report rules for the client's logo and for publishing. If only the Artifact tool is available, pass `--fragment`.

To change a published report, edit `findings.json`, run `bs share` again, and republish to the same link.

## Videos

```
bs video <client> --run <name> <device> [--session N] [--out FILE]
```

Downloads a session's recording to `~/Downloads` by default, for a clip to post in chat. A device that was retried has
more than one session, and `--session` picks which, starting at 0. BrowserStack marks a session failed whenever a step
errored, even if a retry captured it later, so say so when sharing the video.
