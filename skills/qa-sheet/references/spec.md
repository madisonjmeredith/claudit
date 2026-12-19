# The spec

`build-sheet` turns one JSON file into both sheets. `example-shopify.json` and `example-magento.json` are short finished
ones.

```json
{
  "client": "Example Outfitters",
  "title": "Example Outfitters QA Testing Sheet",
  "internal_title": "Example Outfitters Internal QA",
  "heading": "Example Outfitters Testing",
  "brand": {"color": "#1F3A2E", "text_color": "#FFFFFF", "tint": "#E7EEE9"},
  "groups": [
    {"name": "Frontend", "rows": [
      {"section": "Before you start"},
      {"note": "Open this link first: ..."},
      {"test": "Home page: main banner, and the \"Shop tents\" button goes to the right page"}
    ]},
    {"name": "Backend (Shopify admin)", "rows": [
      {"test": "Refund the test order"}
    ]}
  ],
  "ga4": {"measurement_id": "G-XXXXXXX", "groups": [
    {"name": "Store funnel", "events": [{"event": "view_item", "trigger": "A product page loads"}]}
  ]},
  "browsers": []
}
```

- `client` and `groups` are required. `title`, `internal_title`, and `heading` have the defaults shown.
- A row is exactly one of `section` (a shaded heading), `note` (an italic line with no checkbox), or `test` (a checkbox
  row). Each group needs at least one `test`.
- `site` on a `test` row says which store or theme to check it on: a short name, or `Both`. Any `site` adds a TEST ON
  column beside the item.
- `ga4.note` replaces the line about where to check the events. Set it when analytics is off on the test site, to say
  they get checked at launch. Leave out `ga4` when the site doesn't send GA4 events.

## `brand`

Every key is optional.

- `color`: the title bar and group bars. Use the brand's darkest surface, header, or button color. Avoid reds and greens
  bright enough to read as fail and pass. Default: dark gray.
- `text_color`: the text on `color`. Default: white.
- `tint`: the shaded section rows, a pale tint of the brand's light color, about 40% of it mixed with white. Default:
  pale gray-blue.
- `heading_font` and `body_font`: Google Sheets draws Google Fonts by name. For anything else, such as an Adobe font or an
  uploaded one, leave the default, Arial. On Shopify, the families are in the theme's `type_header_font` and
  `type_body_font` settings (`poppins_n6` is Poppins).

Take these from the design being launched: the redesign branch's `config/settings_data.json` on Shopify, or the theme's
design tokens or Tailwind config elsewhere.

## Internal fields

The client sheet ignores these, except `client_note`.

| Where | Keys |
|---|---|
| A `test` row | `result`, `issue`, `priority`, `owner`, `client_note` |
| A `ga4` event | `result`, `issue` |
| A `browsers` entry, one per session | `device`, `browser`, `result`, `issue` |

`result` is `pass`, `fail`, or `skip`. `priority` is `blocker`, `should-fix`, or `decide`. SKILL.md says when to use each.
