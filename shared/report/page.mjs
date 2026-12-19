import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const FONTS = 'https://fonts.googleapis.com/css2?family=Archivo:wght@400;700;800&family=Inter:wght@400;500;600;700&display=swap';

const ICONS = {
  first: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/>',
  next: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  ok: '<circle cx="12" cy="12" r="10"/><path d="m8.5 12.5 2.5 2.5 4.5-5.5"/>',
  decision: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
};
const SPRITE = `<svg class="icon-sprite" aria-hidden="true">
${Object.entries(ICONS).map(([id, paths]) => `  <symbol id="icon-${id}" viewBox="0 0 24 24">${paths}</symbol>`).join('\n')}
</svg>`;
const MARK = `<svg class="colophon-mark" viewBox="0 0 100 100" aria-hidden="true">
    <polygon points="50,10 90,32 50,54 10,32" fill="#225da3"/>
    <polygon points="50,54 90,32 90,76 50,98" fill="#214d83"/>
    <polygon points="50,54 10,32 10,76 50,98" fill="#2a6ab4"/>
  </svg>`;

export const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export function typographic(s) {
  return s.replace(/(\w)'(\w)/g, '$1’$2').replace(/(^|[\s(])'/g, '$1‘').replace(/'/g, '’')
    .replace(/(^|[\s(])"/g, '$1“').replace(/"/g, '”');
}
export const inline = s => esc(s).replace(/(^|[\s(“])\*([^*\s][^*]*)\*/g, '$1<span class="term">$2</span>');
export const icon = (id, cls) => `<svg class="${cls}" aria-hidden="true"><use href="#icon-${id}"/></svg>`;
export const badge = (tone, text) => `<span class="badge badge--${tone}">${icon(tone, 'badge-icon')}${esc(text)}</span>`;

export const FIX_FIRST = { id: 'fix-first', title: 'Fix first', tone: 'first', badge: 'Biggest effect' };
export const FIX_NEXT = { id: 'fix-next', title: 'Fix next', tone: 'next', badge: 'Worth doing' };
export const DECISIONS = { id: 'decisions', title: 'Your decisions' };
export const CHECKED = { id: 'checked', title: 'How we checked', cls: 'lede-block' };

export const section = ({ id, title, tone, badge: label, count, cls }, content) => `
    <section${cls ? ` class="${cls}"` : ''} id="${id}">
      <h2>${esc(title)}${label ? ` ${badge(tone, label)}` : ''}${count ? ` <span class="count">${count}</span>` : ''}</h2>
${content}
    </section>`;
export const findingsList = entries => `      <ol class="findings">
${entries.join('\n')}
      </ol>`;
export const plainList = (items, indent = '      ') => `${indent}<ul class="plain-list">
${items.map(i => `${indent}  <li>${inline(i)}</li>`).join('\n')}
${indent}</ul>`;
export const decisionsSection = entries => section({ ...DECISIONS, count: `${entries.length} waiting` }, findingsList(entries));
export const decisionsCard = (count, client) => ({ href: DECISIONS.id, tone: 'decision', label: DECISIONS.title, value: count, note: `Waiting on ${client}`, link: 'View section' });

function card({ href, tone, label, value, note, link }) {
  return `      <a class="summary-card" href="#${esc(href)}">
        <span class="summary-label">${icon(tone, `summary-icon summary-icon--${tone}`)}${esc(label)}</span>
        <span class="summary-count">${esc(value)}</span>
        <span class="summary-note">${esc(note)}</span>
        <span class="summary-link">${esc(link)} <span aria-hidden="true">&darr;</span></span>
      </a>`;
}

export function page({ client, title, accent, eyebrow, dek, facts, cards, toc, body, colophon, logo, after = '', fragment = false }) {
  const head = `<title>${esc(title)}</title>
<meta name="claude:search" content="${esc(`${title}: a client report with a prioritized list of what to fix, the decisions waiting on the client, and how it was checked. A light, printed-document look in blues.`)}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${esc(FONTS)}">
<style>
${readFileSync(join(HERE, 'styles.css'), 'utf8').trim()}
</style>`;

  const content = `${SPRITE}

<header class="brandbar">
  <img class="brandbar-logo" src="cadence-labs-logo.png" alt="Cadence Labs">
  <p class="prepared-for">Prepared for ${logo ? `<img class="client-logo" src="${esc(logo)}" alt="${esc(client)}">` : `<span class="client-name">${esc(client)}</span>`}</p>
</header>

<main>
  <div class="masthead">
    <p class="eyebrow">${esc(eyebrow)}</p>
    <h1><span class="accent">${esc(accent)}</span> audit</h1>
    <p class="dek">${esc(client)} &mdash; ${esc(dek)}</p>
    <p class="review-meta">${facts.map(([label, value]) => `<strong>${esc(label)}</strong> ${esc(value)}`).join(' &middot; ')}</p>
    <div class="summary">
${cards.map(card).join('\n')}
    </div>
    <nav class="toc" aria-labelledby="toc-label">
      <p class="toc-label" id="toc-label">In this report</p>
      <ul class="toc-list">
${toc.map(([id, label]) => `        <li><a href="#${esc(id)}">${esc(label)}</a></li>`).join('\n')}
      </ul>
    </nav>
  </div>

  <div class="report">
${body.filter(Boolean).join('\n')}
  </div>
</main>

<footer class="colophon">
  ${MARK}
  <p>${colophon.map(esc).join('<br>')}</p>
</footer>
${after}`;

  if (fragment) return `${head}\n\n${content}`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${head}
</head>
<body>
${content}
</body>
</html>
`;
}

export function findLogo(dir) {
  return existsSync(dir) ? readdirSync(dir).find(f => /^client-logo\.(svg|png|jpe?g|webp|gif)$/i.test(f)) : undefined;
}

export function writePage(dir, html, { icon: pageIcon, title, logo, files = [] }) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.html'), html);
  copyFileSync(join(HERE, 'cadence-labs-logo.png'), join(dir, 'cadence-labs-logo.png'));
  const all = ['index.html', 'cadence-labs-logo.png', ...(logo ? [logo] : []), ...files];
  console.log(`title: ${title}\nicon: ${pageIcon}`);
  console.log(logo ? `client logo: ${logo}` : 'client logo: none (put client-logo.svg, .png, .jpg, or .webp in the folder and rebuild; until then the bar names the client)');
  console.log('files:\n' + JSON.stringify(all.map(f => ({ as: f, path: resolve(dir, f) })), null, 1));
}
