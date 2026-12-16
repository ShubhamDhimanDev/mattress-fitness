#!/usr/bin/env node
// Client promotion, 2026-12-16 to 2027-01-10. Separate jobs, each with its own manifest in scripts/catalog/.runs/
// (git-ignored) so one can be undone without the others.
//
//   prices     "Buy King for Queen price" on the active Aireloom and Molecule mattresses: each King and California King
//              variant takes the price of the Queen variant with the same foundation (owner, 2026-12-16: a King set costs
//              the Queen set price). The regular price becomes the compare-at price. Split King is not touched. A run
//              lists every King variant in its manifest, so the latest `promo-prices` manifest alone restores them all.
//   kingsdown  Takes Kingsdown off the site "for now": its active products are archived and its collection is unpublished.
//   freebase   Switches off the "Free adjustable base" automatic discounts (owner, 2026-12-16: the promotion replaces them).
//
//   ENV_FILE=storefront/.env.demo bash scripts/setup/with-admin-token.sh node scripts/catalog/promo-2026-12/apply.mjs prices            # dry run
//   ... apply.mjs prices --live        ... apply.mjs kingsdown --live        ... apply.mjs freebase --live
//   ... apply.mjs --restore scripts/catalog/.runs/promo-<job>-<time>.json [--live]     # END OF PROMOTION: restore `prices`
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const args = process.argv.slice(2);
const live = args.includes('--live');
const restoreIndex = args.indexOf('--restore');
const restoreFile = restoreIndex >= 0 ? args[restoreIndex + 1] : undefined;
const job = restoreFile ? undefined : args.find((a) => !a.startsWith('--'));
const {STORE, SHOPIFY_ADMIN_API_ACCESS_TOKEN: TOKEN, SHOPIFY_ALLOWED_STORES: ALLOWED = ''} = process.env;
if (!STORE || !TOKEN) {
  console.error('Set STORE and SHOPIFY_ADMIN_API_ACCESS_TOKEN (run through scripts/setup/with-admin-token.sh).');
  process.exit(2);
}
if (!ALLOWED.split(',').map((s) => s.trim()).includes(STORE)) {
  console.error(`Refused: ${STORE} is not listed in SHOPIFY_ALLOWED_STORES.`);
  process.exit(3);
}
if (!restoreFile && !['prices', 'kingsdown', 'freebase'].includes(job)) {
  console.error('Name the job, "prices", "kingsdown" or "freebase", or give --restore <manifest>.');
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
async function products(query) {
  const found = [];
  let after = null;
  do {
    const page = (
      await gql(
        `query($q: String, $a: String){products(first:40, query:$q, after:$a){pageInfo{hasNextPage endCursor} nodes{id handle vendor productType status variants(first:100){nodes{id price compareAtPrice selectedOptions{name value}}}}}}`,
        {q: query, a: after},
      )
    ).products;
    found.push(...page.nodes);
    after = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
  } while (after);
  return found;
}

const cents = (value) => (value === null ? null : Math.round(Number(value) * 100));
const money = (value) => (value === null ? null : (value / 100).toFixed(2));
let failed = 0;
function report(label, errors) {
  if (errors.length === 0) return;
  console.error(`FAILED ${label}: ${JSON.stringify(errors)}`);
  failed += 1;
}
async function setPrices(productId, handle, variants) {
  const data = await gql(
    `mutation($id: ID!, $v: [ProductVariantsBulkInput!]!){productVariantsBulkUpdate(productId:$id, variants:$v){userErrors{field message}}}`,
    {id: productId, v: variants.map(({id, price, compareAtPrice}) => ({id, price, compareAtPrice}))},
  );
  report(handle, data.productVariantsBulkUpdate.userErrors);
}
async function setStatus(id, handle, status) {
  const data = await gql(`mutation($p: ProductUpdateInput!){productUpdate(product:$p){userErrors{field message}}}`, {p: {id, status}});
  report(handle, data.productUpdate.userErrors);
}
async function setPublished(collectionId, publicationIds, publish) {
  const name = publish ? 'publishablePublish' : 'publishableUnpublish';
  const data = await gql(`mutation($id: ID!, $input: [PublicationInput!]!){${name}(id:$id, input:$input){userErrors{field message}}}`, {
    id: collectionId,
    input: publicationIds.map((publicationId) => ({publicationId})),
  });
  report('collection', data[name].userErrors);
}
async function setDiscount(id, title, active) {
  const name = active ? 'discountAutomaticActivate' : 'discountAutomaticDeactivate';
  const data = await gql(`mutation($id: ID!){${name}(id:$id){userErrors{field message}}}`, {id});
  report(title, data[name].userErrors);
}

const dir = fileURLToPath(new URL('../.runs/', import.meta.url));
/** Written before the first change, so an interrupted run can still be undone. */
function save(manifest) {
  mkdirSync(dir, {recursive: true});
  const file = `${dir}promo-${manifest.job}-${manifest.at.replace(/[:.]/g, '-')}.json`;
  writeFileSync(file, JSON.stringify(manifest, null, 1));
  console.log(`Manifest: ${file}`);
}

async function prices() {
  const manifest = {store: STORE, job: 'prices', at: new Date().toISOString(), products: []};
  const writes = [];
  const targets = (await products('(vendor:Aireloom OR vendor:Molecule) AND status:active')).filter(
    (p) => ['Aireloom', 'Molecule'].includes(p.vendor) && p.productType === 'Mattress' && p.status === 'ACTIVE',
  );
  for (const product of targets) {
    const option = (v, name) => v.selectedOptions.find((o) => o.name === name)?.value;
    const rest = (v) => v.selectedOptions.filter((o) => o.name !== 'Size').map((o) => o.value).join('/');
    const variants = product.variants.nodes;
    const entries = [];
    const updates = [];
    const notes = [];
    for (const v of variants) {
      const size = option(v, 'Size');
      if (size !== 'King' && size !== 'California King') continue;
      const queen = variants.find((q) => option(q, 'Size') === 'Queen' && rest(q) === rest(v));
      if (!queen) continue;
      // Once a run has been made, the regular price is the compare-at price.
      const regular = cents(v.compareAtPrice ?? v.price);
      const promo = cents(queen.price);
      if (promo >= regular) continue;
      const entry = {id: v.id, from: {price: money(regular), compareAtPrice: null}, to: {price: money(promo), compareAtPrice: money(regular)}};
      entries.push(entry);
      if (cents(v.price) === promo && v.compareAtPrice !== null) continue;
      updates.push(entry);
      notes.push(`${size} ${rest(v) || 'mattress'} ${v.price} -> ${queen.price}`);
    }
    console.log(`${updates.length === 0 ? 'unchanged' : live ? 'UPDATE' : 'would update'} ${product.handle}: ${updates.length} variants (${notes.join(', ') || 'nothing to change'})`);
    if (entries.length > 0) manifest.products.push({id: product.id, handle: product.handle, variants: entries});
    if (updates.length > 0) writes.push({id: product.id, handle: product.handle, variants: updates});
  }
  const count = writes.reduce((n, p) => n + p.variants.length, 0);
  console.log(`${live ? 'Updating' : 'Dry run:'} ${count} variants on ${writes.length} of ${targets.length} mattresses.`);
  if (!live || count === 0) return;
  save(manifest);
  for (const p of writes) await setPrices(p.id, p.handle, p.variants.map((v) => ({id: v.id, ...v.to})));
}

async function kingsdown() {
  const active = (await products('vendor:Kingsdown AND status:active')).filter((p) => p.vendor === 'Kingsdown' && p.status === 'ACTIVE');
  const collection = (
    await gql(`{c: collectionByIdentifier(identifier:{handle:"kingsdown"}){id resourcePublicationsV2(first:20){nodes{isPublished publication{id}}}}}`)
  ).c;
  const publicationIds = collection?.resourcePublicationsV2.nodes.filter((n) => n.isPublished).map((n) => n.publication.id) ?? [];
  const types = active.reduce((all, p) => ({...all, [p.productType]: (all[p.productType] ?? 0) + 1}), {});
  console.log(`${live ? 'Archiving' : 'Dry run: would archive'} ${active.length} products ${JSON.stringify(types)} and unpublishing the collection from ${publicationIds.length} channels.`);
  if (!live || (active.length === 0 && publicationIds.length === 0)) return;
  save({
    store: STORE,
    job: 'kingsdown',
    at: new Date().toISOString(),
    products: active.map((p) => ({id: p.id, handle: p.handle})),
    collection: publicationIds.length > 0 ? {id: collection.id, publicationIds} : null,
  });
  for (const p of active) await setStatus(p.id, p.handle, 'ARCHIVED');
  if (publicationIds.length > 0) await setPublished(collection.id, publicationIds, false);
}

async function freebase() {
  const found = (await gql(`{automaticDiscountNodes(first:100){nodes{id automaticDiscount{... on DiscountAutomaticBxgy{title status}}}}}`))
    .automaticDiscountNodes.nodes.filter(
      (n) => n.automaticDiscount.status === 'ACTIVE' && n.automaticDiscount.title?.startsWith('Free adjustable base'),
    )
    .map((n) => ({id: n.id, title: n.automaticDiscount.title}));
  for (const d of found) console.log(`${live ? 'DEACTIVATE' : 'would deactivate'} ${d.title}`);
  console.log(`${found.length} discounts.`);
  if (!live || found.length === 0) return;
  save({store: STORE, job: 'freebase', at: new Date().toISOString(), discounts: found});
  for (const d of found) await setDiscount(d.id, d.title, false);
}

async function restore(manifest) {
  if (manifest.store !== STORE) {
    console.error(`Refused: the manifest was made on ${manifest.store}, not ${STORE}.`);
    process.exit(3);
  }
  if (manifest.job === 'prices') {
    for (const p of manifest.products) {
      const stored = (await gql(`query($id: ID!){product(id:$id){variants(first:100){nodes{id price compareAtPrice}}}}`, {id: p.id})).product;
      const current = new Map((stored?.variants.nodes ?? []).map((v) => [v.id, v]));
      // Only a variant that still holds what the promotion wrote is put back.
      const back = p.variants.filter((v) => {
        const now = current.get(v.id);
        return now && cents(now.price) === cents(v.to.price) && cents(now.compareAtPrice) === cents(v.to.compareAtPrice);
      });
      console.log(`${live ? 'RESTORE' : 'would restore'} ${p.handle}: ${back.length} of ${p.variants.length}`);
      if (live && back.length > 0) await setPrices(p.id, p.handle, back.map((v) => ({id: v.id, ...v.from})));
    }
    return;
  }
  if (manifest.job === 'freebase') {
    for (const d of manifest.discounts) {
      console.log(`${live ? 'ACTIVATE' : 'would activate'} ${d.title}`);
      if (live) await setDiscount(d.id, d.title, true);
    }
    return;
  }
  console.log(`${live ? 'Restoring' : 'Dry run: would restore'} ${manifest.products.length} products to ACTIVE and republishing the collection.`);
  if (!live) return;
  for (const p of manifest.products) await setStatus(p.id, p.handle, 'ACTIVE');
  if (manifest.collection) await setPublished(manifest.collection.id, manifest.collection.publicationIds, true);
}

console.log(`Store: ${STORE}`);
if (restoreFile) await restore(JSON.parse(readFileSync(restoreFile, 'utf8')));
else await {prices, kingsdown, freebase}[job]();
console.log(`${failed} problems.`);
process.exit(failed > 0 ? 1 : 0);
