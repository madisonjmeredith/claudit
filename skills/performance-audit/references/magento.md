# Magento, for the performance audit

What only this audit needs. The shared Magento file covers recognizing the platform, the live build, the pages, the
scope, and the fix phase.

## Probe settings

Add the store's media and static hosts to `OWN_HOSTS` when they sit on another domain. Keep extension code that the
site serves itself as its own, since the theme can change it.

## Usual causes

- **A full-page cache miss.** The first visit after a flush renders from scratch, and so does any page a block with
  `cacheable="false"` sits on. Check `X-Magento-Cache-Debug` where it's sent, and load each page twice before
  comparing server times.
- **Luma's script loading.** RequireJS fetches modules one after another, so the wait shows up as a long chain in the
  waterfall. Bundling and merging are admin settings, and they can make it worse; measure before recommending one.
- **Hyvä** ships little JavaScript. When a Hyvä page is slow, look at images, the server, and third parties first.
- **Private content.** The minicart and messages arrive after load and can push the header around.

## Static review

- Pathspec: `app/design/frontend/<Vendor> app/code/<Vendor>`, for the team's own namespaces.
- `EXTRA_FILES`: the theme's `default_head_blocks.xml` and `default.xml`.
- Platform notes for the subagent: blocks marked `cacheable="false"`; product collections loaded inside a loop or with
  no page size; scripts added in the head with no `defer`; images printed without dimensions; `data-mage-init` widgets
  that run on every page.
