#!/usr/bin/env node
// Sets the Shopify SEO title and description of products and collections from a sheet (owner request 2026-12-16:
// puffy-seo.csv). The storefront appends " | Mattress Fitness" to an admin SEO title, so that ending is left off the
// stored value. Shopify has no keywords field and search engines ignore the meta keywords tag, so the keyword columns are
// not written. Previous values go to a manifest in scripts/catalog/.runs/ (git-ignored) and `--restore` puts them back.
//
//   ENV_FILE=storefront/.env.demo bash scripts/setup/with-admin-token.sh node scripts/catalog/seo/apply.mjs scripts/catalog/seo/puffy-seo.csv          # dry run
//   ENV_FILE=storefront/.env.demo bash scripts/setup/with-admin-token.sh node scripts/catalog/seo/apply.mjs scripts/catalog/seo/puffy-seo.csv --live
//   ... apply.mjs --restore scripts/catalog/.runs/seo-<time>.json [--live]
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {parseCsv} from '../csv.mjs';

const SUFFIX = ' | Mattress Fitness';
const args = process.argv.slice(2);
const live = args.includes('--live');
const restoreIndex = args.indexOf('--restore');
const restoreFile = restoreIndex >= 0 ? args[restoreIndex + 1] : undefined;
const sheetFile = restoreIndex >= 0 ? undefined : args.find((a) => !a.startsWith('--'));
const {STORE, SHOPIFY_ADMIN_API_ACCESS_TOKEN: TOKEN, SHOPIFY_ALLOWED_STORES: ALLOWED = ''} = process.env;
if (!STORE || !TOKEN) {
  console.error('Set STORE and SHOPIFY_ADMIN_API_ACCESS_TOKEN (run through scripts/setup/with-admin-token.sh).');
  process.exit(2);
}
if (!ALLOWED.split(',').map((s) => s.trim()).includes(STORE)) {
  console.error(`Refused: ${STORE} is not listed in SHOPIFY_ALLOWED_STORES.`);
  process.exit(3);
}
if (!restoreFile && !sheetFile) {
  console.error('Give the CSV file, or --restore <manifest>.');
  process.exit(2);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const gql = async (query, variables = {}) => {
  for (let attempt = 0; ; attempt += 1) {
    const response = await fetch(`https://${STORE}/admin/api/2026-10/graphql.json`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json', 'X-Shopify-Access-Token': TOKEN},
      body: JSON.stringify({query, variables}),
    });
    const body = await response.json();
    const throttled = response.status === 429 || (body.errors ?? []).some((e) => e.extensions?.code === 'THROTTLED');
    if (throttled && attempt < 6) {
      await sleep(2000 * (attempt + 1));
      continue;
    }
    if (body.errors) throw new Error(JSON.stringify(body.errors).slice(0, 400));
    return body.data;
  }
};

const KINDS = {
  products: {
    read: `query($h: String!){item: productByIdentifier(identifier:{handle:$h}){id seo{title description}}}`,
    write: `mutation($id: ID!, $seo: SEOInput!){result: productUpdate(product:{id:$id, seo:$seo}){userErrors{field message}}}`,
  },
  collections: {
    read: `query($h: String!){item: collectionByIdentifier(identifier:{handle:$h}){id seo{title description}}}`,
    write: `mutation($id: ID!, $seo: SEOInput!){result: collectionUpdate(input:{id:$id, seo:$seo}){userErrors{field message}}}`,
  },
};

/** The sheet's rows as writes. Every row must name a product or collection address and fill both fields. */
function readSheet(file) {
  const parsed = parseCsv(readFileSync(file, 'utf8'));
  if (!parsed.ok) throw new Error(`Row ${parsed.error.row}: ${parsed.error.message}`);
  const [header, ...rows] = parsed.records;
  const column = (name) => {
    const index = header.fields.indexOf(name);
    if (index < 0) throw new Error(`The sheet has no "${name}" column.`);
    return index;
  };
  const [url, title, description] = ['URL', 'Meta Title', 'Meta Description'].map(column);
  return rows.map(({row, fields}) => {
    const [, kind, handle] = /^\/(products|collections)\/([a-z0-9-]+)\/?$/.exec(new URL(fields[url]).pathname) ?? [];
    const full = (fields[title] ?? '').trim();
    const next = {
      title: full.endsWith(SUFFIX) ? full.slice(0, -SUFFIX.length) : full,
      description: (fields[description] ?? '').trim(),
    };
    if (!handle || !next.title || !next.description) throw new Error(`Row ${row}: bad address, title or description.`);
    return {kind, handle, next};
  });
}

const manifestIn = restoreFile ? JSON.parse(readFileSync(restoreFile, 'utf8')) : null;
if (manifestIn && manifestIn.store !== STORE) {
  console.error(`Refused: the manifest was made on ${manifestIn.store}, not ${STORE}.`);
  process.exit(3);
}
const writes = manifestIn
  ? manifestIn.entries.map(({kind, handle, from, to}) => ({kind, handle, next: from, expected: to}))
  : readSheet(sheetFile);
const manifest = {store: STORE, at: new Date().toISOString(), entries: []};
const manifestDir = fileURLToPath(new URL('../.runs/', import.meta.url));
const manifestFile = `${manifestDir}seo-${manifest.at.replace(/[:.]/g, '-')}.json`;
let changed = 0;
let failed = 0;
console.log(`Store: ${STORE}`);
for (const {kind, handle, next, expected} of writes) {
  const label = `${kind}/${handle}`;
  const stored = (await gql(KINDS[kind].read, {h: handle})).item;
  if (!stored) {
    console.log(`MISSING ${label}`);
    failed += 1;
    continue;
  }
  const from = {title: stored.seo.title ?? '', description: stored.seo.description ?? ''};
  if (from.title === next.title && from.description === next.description) {
    console.log(`unchanged ${label}`);
    continue;
  }
  // A restore leaves alone anything edited since this script wrote it.
  if (expected && (from.title !== expected.title || from.description !== expected.description)) {
    console.log(`SKIPPED ${label}: edited since the run being restored`);
    failed += 1;
    continue;
  }
  changed += 1;
  console.log(`${live ? 'UPDATE' : 'would update'} ${label}\n  title: ${JSON.stringify(from.title)} -> ${JSON.stringify(next.title)}\n  description: ${JSON.stringify(from.description)} -> ${JSON.stringify(next.description)}`);
  if (!live) continue;
  if (!manifestIn) {
    // Saved before the write, so an interrupted run can still be undone.
    manifest.entries.push({kind, handle, from, to: next});
    mkdirSync(manifestDir, {recursive: true});
    writeFileSync(manifestFile, JSON.stringify(manifest, null, 1));
  }
  const errors = (await gql(KINDS[kind].write, {id: stored.id, seo: next})).result.userErrors;
  if (errors.length > 0) {
    console.error(`FAILED ${label}: ${JSON.stringify(errors)}`);
    failed += 1;
  }
}
if (manifest.entries.length > 0) console.log(`Manifest: ${manifestFile}`);
console.log(`${live ? 'Updated' : 'Dry run: would update'} ${changed} of ${writes.length}, ${failed} problems.`);
process.exit(failed > 0 ? 1 : 0);
