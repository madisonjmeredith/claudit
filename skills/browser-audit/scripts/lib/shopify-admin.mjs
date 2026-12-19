import { execFile } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { siteUrl } from './config.mjs';

const domain = (store) => siteUrl(store, 'shopify').hostname;

export function themesFromToml(repo, store) {
  const file = ['shopify.theme.toml', 'src/shopify.theme.toml'].map((f) => path.join(repo, f)).find(existsSync);
  if (!file) return [];
  const blocks = [];
  let current = null;
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const head = line.match(/^\s*\[environments\.([^\]]+)\]/);
    if (head) {
      current = { env: head[1] };
      blocks.push(current);
      continue;
    }
    const kv = line.match(/^\s*(store|theme)\s*=\s*"([^"]*)"/);
    if (kv && current) current[kv[1]] = kv[2];
  }
  return blocks.filter((b) => b.theme && b.store && domain(b.store) === domain(store));
}

const PRODUCTS = `
query BsProducts($cursor: String) {
  products(first: 250, after: $cursor, query: "status:active") {
    pageInfo { hasNextPage endCursor }
    nodes { handle title templateSuffix isGiftCard onlineStoreUrl options { name values } }
  }
}`;

const STORE = `
query BsStore {
  shop { name }
  collections(first: 250) { nodes { handle title templateSuffix productsCount { count } } }
  themes(first: 250) { nodes { id name role } }
}`;

async function query(store, text, variables) {
  const tmp = await mkdtemp(path.join(os.tmpdir(), 'bs-admin-'));
  try {
    const q = path.join(tmp, 'q.graphql');
    const out = path.join(tmp, 'out.json');
    await writeFile(q, text);
    const args = ['store', 'execute', '-s', store, '--no-input', '-j', '--query-file', q, '--output-file', out];
    if (variables) args.push('-v', JSON.stringify(variables));
    await new Promise((resolve, reject) => {
      execFile('shopify', args, (err, stdout, stderr) => (err ? reject(Object.assign(err, { stderr })) : resolve()));
    });
    return JSON.parse(await readFile(out, 'utf8'));
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
}

export async function adminData(store) {
  const metaQuery = query(store, STORE);
  const products = [];
  let cursor = null;
  for (let i = 0; i < 8; i++) {
    const data = (await query(store, PRODUCTS, cursor ? { cursor } : null)).products;
    products.push(...data.nodes);
    if (!data.pageInfo.hasNextPage) break;
    cursor = data.pageInfo.endCursor;
  }
  const meta = await metaQuery;
  return { products, collections: meta.collections.nodes, themes: meta.themes.nodes, shop: meta.shop };
}
