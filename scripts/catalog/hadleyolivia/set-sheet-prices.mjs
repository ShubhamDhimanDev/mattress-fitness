#!/usr/bin/env node
// Sets the Aireloom prices from the owner's price sheet (aireloom-sheet-prices.json: handle -> size -> price, 2026-11-25).
// The sheet gives one price per model and size, taken as the mattress-only price: the "No Foundation" variant gets it, and a
// foundation variant keeps its current surcharge over the No Foundation variant (the surcharge is the retailer's, per size).
// Sizes the sheet leaves out (Split King, and the blanks of M2 Firm, M2 Luxury Firm, M2+ Plush) are not touched. Compare-at is
// left as it is (none, since the sale was removed on 2026-11-12). Every changed variant goes into a manifest in
// scripts/catalog/.runs/ (git-ignored) with its previous price, and `--restore <manifest>` puts it back.
//
//   ENV_FILE=storefront/.env.demo bash scripts/setup/with-admin-token.sh node scripts/catalog/hadleyolivia/set-sheet-prices.mjs          # dry run
//   ENV_FILE=storefront/.env.demo bash scripts/setup/with-admin-token.sh node scripts/catalog/hadleyolivia/set-sheet-prices.mjs --live
//   ... --restore scripts/catalog/.runs/aireloom-sheet-prices-<time>.json [--live]
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const args = process.argv.slice(2);
const live = args.includes('--live');
const restoreIndex = args.indexOf('--restore');
const restoreFile = restoreIndex >= 0 ? args[restoreIndex + 1] : undefined;
const {STORE, SHOPIFY_ADMIN_API_ACCESS_TOKEN: TOKEN, SHOPIFY_ALLOWED_STORES: ALLOWED = ''} = process.env;
if (!STORE || !TOKEN) {
  console.error('Set STORE and SHOPIFY_ADMIN_API_ACCESS_TOKEN (run through scripts/setup/with-admin-token.sh).');
  process.exit(2);
}
if (!ALLOWED.split(',').map((s) => s.trim()).includes(STORE)) {
  console.error(`Refused: ${STORE} is not listed in SHOPIFY_ALLOWED_STORES.`);
  process.exit(3);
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
const READ = `query($h: String!){productByIdentifier(identifier:{handle:$h}){id variants(first:100){nodes{id price selectedOptions{name value}}}}}`;
const UPDATE = `mutation($id: ID!, $variants: [ProductVariantsBulkInput!]!){productVariantsBulkUpdate(productId:$id, variants:$variants){userErrors{field message}}}`;
const money = (value) => Number(value).toFixed(2);
const option = (variant, name) => variant.selectedOptions.find((o) => o.name === name)?.value;

async function write(productId, handle, variants) {
  const errors = (await gql(UPDATE, {id: productId, variants})).productVariantsBulkUpdate.userErrors;
  if (errors.length > 0) console.error(`FAILED ${handle}: ${JSON.stringify(errors)}`);
  return errors.length;
}

if (restoreFile) {
  const manifest = JSON.parse(readFileSync(restoreFile, 'utf8'));
  let failed = 0;
  for (const entry of manifest.products) {
    const stored = (await gql(READ, {h: entry.handle})).productByIdentifier;
    if (!stored) {
      console.log(`MISSING ${entry.handle}`);
      failed += 1;
      continue;
    }
    const current = new Map(stored.variants.nodes.map((v) => [v.id, v.price]));
    // Only a variant that still holds the value this run wrote is put back.
    const back = entry.variants.filter((v) => money(current.get(v.id) ?? -1) === v.to).map((v) => ({id: v.id, price: v.from}));
    console.log(`${live ? 'RESTORE' : 'would restore'} ${entry.handle}: ${back.length} of ${entry.variants.length}`);
    if (live && back.length > 0) failed += await write(stored.id, entry.handle, back);
  }
  process.exit(failed > 0 ? 1 : 0);
}

const sheet = JSON.parse(readFileSync(fileURLToPath(new URL('./aireloom-sheet-prices.json', import.meta.url)), 'utf8'));
const manifest = {store: STORE, at: new Date().toISOString(), products: []};
let changed = 0;
let failed = 0;
for (const [handle, bySize] of Object.entries(sheet)) {
  const stored = (await gql(READ, {h: handle})).productByIdentifier;
  if (!stored) {
    console.log(`MISSING ${handle}`);
    failed += 1;
    continue;
  }
  const variants = stored.variants.nodes;
  const base = (size) => variants.find((v) => option(v, 'Size') === size && option(v, 'Foundation') === 'No Foundation');
  const updates = [];
  const log = [];
  for (const [size, sheetPrice] of Object.entries(bySize)) {
    const noFoundation = base(size);
    if (!noFoundation) {
      console.log(`  no No Foundation variant for ${size} on ${handle}`);
      failed += 1;
      continue;
    }
    const surchargeBase = Number(noFoundation.price);
    for (const variant of variants.filter((v) => option(v, 'Size') === size)) {
      const next = money(sheetPrice + (Number(variant.price) - surchargeBase));
      if (money(variant.price) !== next) updates.push({id: variant.id, from: money(variant.price), to: next});
    }
    log.push(`${size} ${money(noFoundation.price)}->${money(sheetPrice)}`);
  }
  changed += updates.length;
  console.log(`${updates.length === 0 ? 'unchanged' : live ? 'UPDATE ' : 'would update'} ${handle}: ${updates.length} variants (${log.join(', ')})`);
  if (updates.length === 0) continue;
  manifest.products.push({handle, variants: updates});
  if (live) failed += await write(stored.id, handle, updates.map((u) => ({id: u.id, price: u.to})));
}
if (live && changed > 0) {
  const dir = fileURLToPath(new URL('../.runs/', import.meta.url));
  mkdirSync(dir, {recursive: true});
  const file = `${dir}aireloom-sheet-prices-${manifest.at.replace(/[:.]/g, '-')}.json`;
  writeFileSync(file, JSON.stringify(manifest, null, 1));
  console.log(`Manifest: ${file}`);
}
console.log(`${live ? 'Updated' : 'Dry run: would update'} ${changed} variants, ${failed} problems.`);
process.exit(failed > 0 ? 1 : 0);
