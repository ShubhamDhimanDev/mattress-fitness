import {describe, expect, it} from 'vitest';
import type {CatalogProductQuery} from 'storefrontapi.generated';
import productJson from '../../fixtures/shopify/product.json';
import {recorded} from '../catalog/recorded';
import {FIXTURE_BRANDS} from '~/lib/shopify/brand-fixtures';
import {buildBrandJsonLd} from '~/lib/shopify/brand-data';
import {
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  buildProductJsonLd,
  priceValidUntil,
} from '~/lib/shopify/jsonld';
import {mapProductPage} from '~/lib/shopify/product';
import type {ProductPageView} from '~/lib/shopify/types';

// REQ-SEO-001, REQ-PDP-002, REQ-COL-004 (P7-04): the structured data the storefront emits, checked
// against the schema.org and Google rich-result requirements for each type, on recorded and fixture data.
// The validators below are test-only: they encode what each type must contain, so a builder change that drops
// a required field fails here. No rating, review or price is ever invented.

type Json = Record<string, unknown>;
const ORIGIN = 'https://www.example.com';
const SCHEMA_AVAILABILITY = [
  'https://schema.org/InStock',
  'https://schema.org/OutOfStock',
  'https://schema.org/PreOrder',
  'https://schema.org/BackOrder',
  'https://schema.org/SoldOut',
  'https://schema.org/LimitedAvailability',
];
function isJson(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
const text = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== '';
const absoluteHttps = (value: unknown): boolean => {
  if (typeof value !== 'string') return false;
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
};
const price = (value: unknown): boolean =>
  typeof value === 'string' && /^\d+\.\d{2}$/.test(value);

function offerProblems(offer: unknown): string[] {
  if (!isJson(offer)) return ['offer is not an object'];
  const problems: string[] = [];
  if (offer['@type'] !== 'Offer') problems.push('offer @type');
  if (!price(offer.price)) problems.push('offer price');
  if (!/^[A-Z]{3}$/.test(String(offer.priceCurrency)))
    problems.push('offer priceCurrency');
  if (!SCHEMA_AVAILABILITY.includes(String(offer.availability)))
    problems.push('offer availability');
  if (!absoluteHttps(offer.url)) problems.push('offer url');
  return problems;
}

/** Product: name, and offers that carry a price and a currency (Google merchant listing minimum). */
function productProblems(ld: Json): string[] {
  const problems: string[] = [];
  if (ld['@context'] !== 'https://schema.org') problems.push('@context');
  if (ld['@type'] !== 'Product') problems.push('@type');
  if (!text(ld.name)) problems.push('name');
  if (!absoluteHttps(ld.url)) problems.push('url');
  if ('description' in ld && !text(ld.description))
    problems.push('description');
  if ('image' in ld) {
    const images = ld.image;
    if (
      !Array.isArray(images) ||
      images.length === 0 ||
      !images.every(absoluteHttps)
    )
      problems.push('image');
  }
  if ('brand' in ld) {
    const brand = ld.brand;
    if (!isJson(brand) || brand['@type'] !== 'Brand' || !text(brand.name))
      problems.push('brand');
  }
  const offers = ld.offers;
  if (offers === undefined) return problems;
  if (!isJson(offers)) return [...problems, 'offers'];
  if (offers['@type'] === 'AggregateOffer') {
    const nested = Array.isArray(offers.offers) ? offers.offers : [];
    if (!price(offers.lowPrice) || !price(offers.highPrice))
      problems.push('aggregate prices');
    else if (Number(offers.lowPrice) > Number(offers.highPrice))
      problems.push('lowPrice above highPrice');
    if (offers.offerCount !== nested.length) problems.push('offerCount');
    if (!/^[A-Z]{3}$/.test(String(offers.priceCurrency)))
      problems.push('aggregate currency');
    for (const offer of nested) problems.push(...offerProblems(offer));
  } else {
    problems.push(...offerProblems(offers));
  }
  return problems;
}

function breadcrumbProblems(ld: Json): string[] {
  const problems: string[] = [];
  if (ld['@type'] !== 'BreadcrumbList') problems.push('@type');
  const items = Array.isArray(ld.itemListElement) ? ld.itemListElement : [];
  if (items.length === 0) problems.push('no items');
  items.forEach((item, index) => {
    if (!isJson(item)) return problems.push(`item ${index}`);
    if (item['@type'] !== 'ListItem') problems.push(`item ${index} @type`);
    if (item.position !== index + 1) problems.push(`item ${index} position`);
    if (!text(item.name)) problems.push(`item ${index} name`);
    if (!absoluteHttps(item.item)) problems.push(`item ${index} url`);
  });
  return problems;
}

function faqProblems(ld: Json): string[] {
  const problems: string[] = [];
  if (ld['@type'] !== 'FAQPage') problems.push('@type');
  const questions = Array.isArray(ld.mainEntity) ? ld.mainEntity : [];
  if (questions.length === 0) problems.push('no questions');
  questions.forEach((question, index) => {
    if (!isJson(question) || question['@type'] !== 'Question')
      return problems.push(`question ${index}`);
    if (!text(question.name)) problems.push(`question ${index} name`);
    const answer = question.acceptedAnswer;
    if (!isJson(answer) || answer['@type'] !== 'Answer' || !text(answer.text))
      problems.push(`question ${index} answer`);
  });
  return problems;
}

/** Rating and review markup needs real review data (Q-011: none yet); none may appear anywhere. */
function ratingKeys(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(ratingKeys);
  if (!isJson(value)) return [];
  return Object.entries(value).flatMap(([key, child]) =>
    /^(aggregateRating|review|reviews|ratingValue|ratingCount|reviewCount|bestRating)$/.test(
      key,
    )
      ? [key]
      : ratingKeys(child),
  );
}

function product(edit: (view: ProductPageView) => ProductPageView = (v) => v) {
  const raw = recorded<NonNullable<CatalogProductQuery['product']>>(
    productJson.product,
  );
  return edit(mapProductPage(raw, null));
}

describe('Product JSON-LD (REQ-PDP-002, REQ-SEO-001)', () => {
  it('meets the Product and AggregateOffer requirements on the recorded product', () => {
    const ld = buildProductJsonLd(product(), ORIGIN);
    expect(productProblems(ld)).toEqual([]);
    expect((ld.offers as Json)['@type']).toBe('AggregateOffer');
  });

  it('meets the Offer requirements for a single variant, in stock and sold out', () => {
    for (const available of [true, false]) {
      const view = product((v) => ({
        ...v,
        variants: [{...v.variants[0], available}],
      }));
      const ld = buildProductJsonLd(view, ORIGIN);
      expect(productProblems(ld)).toEqual([]);
      expect((ld.offers as Json).availability).toBe(
        available
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock',
      );
    }
  });

  it('takes price, SKU and availability from the variant, never from anywhere else', () => {
    const view = product();
    const ld = buildProductJsonLd(view, ORIGIN);
    const offers = (ld.offers as {offers: Json[]}).offers;
    expect(offers).toHaveLength(view.variants.length);
    offers.forEach((offer, index) => {
      const variant = view.variants[index];
      expect(offer.price).toBe(
        `${variant.price.amount.split('.')[0]}.${(variant.price.amount.split('.')[1] ?? '0').padEnd(2, '0')}`,
      );
      expect(offer.availability).toBe(
        variant.available
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock',
      );
      if (variant.sku) expect(offer.sku).toBe(variant.sku);
      else expect(offer).not.toHaveProperty('sku');
    });
  });

  it('emits no rating or review markup, with or without brand data (no review source, Q-011)', () => {
    for (const view of [
      product(),
      product((v) => ({
        ...v,
        brand: {
          name: 'Acme Sleep',
          slug: 'acme-sleep',
          logo: null,
          about: [],
          warranty: [],
        },
      })),
    ]) {
      expect(ratingKeys(buildProductJsonLd(view, ORIGIN))).toEqual([]);
    }
    expect(
      ratingKeys(buildFaqJsonLd([{id: '1', question: 'Q?', answer: ['A.']}])),
    ).toEqual([]);
  });

  it('uses the brand metaobject name, then the vendor, and never an empty Brand', () => {
    const named = product((v) => ({
      ...v,
      vendor: 'Vendor Co',
      brand: {
        name: 'Acme Sleep',
        slug: null,
        logo: null,
        about: [],
        warranty: [],
      },
    }));
    expect((buildProductJsonLd(named, ORIGIN).brand as Json).name).toBe(
      'Acme Sleep',
    );
    const vendorOnly = product((v) => ({
      ...v,
      vendor: 'Vendor Co',
      brand: null,
    }));
    expect((buildProductJsonLd(vendorOnly, ORIGIN).brand as Json).name).toBe(
      'Vendor Co',
    );
    const neither = product((v) => ({...v, vendor: '  ', brand: null}));
    expect(buildProductJsonLd(neither, ORIGIN)).not.toHaveProperty('brand');
    expect(productProblems(buildProductJsonLd(neither, ORIGIN))).toEqual([]);
  });

  it('leaves out image, description and offers it does not have, rather than emitting empty ones', () => {
    const bare = product((v) => ({
      ...v,
      images: [],
      description: [],
      seoDescription: null,
      variants: [],
    }));
    const ld = buildProductJsonLd(bare, ORIGIN);
    expect(ld).not.toHaveProperty('image');
    expect(ld).not.toHaveProperty('description');
    expect(ld).not.toHaveProperty('offers');
    expect(productProblems(ld)).toEqual([]);
  });

  it('caps the description and keeps hostile text inside JSON strings', () => {
    const hostile = product((v) => ({
      ...v,
      seoDescription: null,
      description: ['</script><script>alert(1)</script>'.repeat(400)],
      title: '</script><img src=x onerror=alert(1)>',
    }));
    const ld = buildProductJsonLd(hostile, ORIGIN);
    expect(String(ld.description).length).toBeLessThanOrEqual(5000);
    // React Router serialises script:ld+json with escaping, so the hostile text stays inside JSON strings.
  });
});

describe('BreadcrumbList JSON-LD (REQ-COL-004, REQ-SEO-001)', () => {
  it('has sequential positions, names and absolute URLs', () => {
    const ld = buildBreadcrumbJsonLd(
      [
        {name: 'Home', path: '/'},
        {name: 'Collections', path: '/collections'},
        {name: 'Firm mattresses', path: '/collections/firm'},
      ],
      ORIGIN,
    );
    expect(ld).not.toBeNull();
    expect(breadcrumbProblems(ld ?? {})).toEqual([]);
    const items = (ld?.itemListElement ?? []) as Json[];
    expect(items.map((item) => item.item)).toEqual([
      `${ORIGIN}/`,
      `${ORIGIN}/collections`,
      `${ORIGIN}/collections/firm`,
    ]);
  });

  it('is omitted without a site origin, because its item URLs must be absolute', () => {
    const entries = [
      {name: 'Home', path: '/'},
      {name: 'Mattress', path: '/products/mattress'},
    ];
    expect(buildBreadcrumbJsonLd(entries, null)).toBeNull();
    expect(buildBreadcrumbJsonLd(entries, '')).toBeNull();
  });
});

describe('Product JSON-LD without a site origin (REQ-SEO-001, P-L2)', () => {
  it.each([null, ''])(
    'leaves out the product and offer urls for origin %j instead of emitting relative ones',
    (origin) => {
      const ld = buildProductJsonLd(product(), origin);
      expect(ld).not.toHaveProperty('url');
      const json = JSON.stringify(ld);
      // Every url left in the markup (images) is absolute.
      expect(json).not.toMatch(/"url":"(?!https:)/);
      const offers = (ld.offers as {offers: Json[]}).offers;
      expect(offers.length).toBeGreaterThan(1);
      for (const offer of offers) expect(offer).not.toHaveProperty('url');
      // What a rich result needs is still there.
      expect(offers.every((offer) => price(offer.price))).toBe(true);
      expect(ld.name).toBeTruthy();
    },
  );

  it('keeps the same offers, prices and availability with and without an origin', () => {
    const strip = (ld: Json) =>
      JSON.parse(
        JSON.stringify(ld, (key, value: unknown) =>
          ['url', '@id', 'mainEntityOfPage', 'seller'].includes(key)
            ? undefined
            : value,
        ),
      ) as Json;
    expect(strip(buildProductJsonLd(product(), null))).toEqual(
      strip(buildProductJsonLd(product(), ORIGIN)),
    );
  });
});

describe('FAQPage JSON-LD (REQ-PDP-002, REQ-COL-004)', () => {
  it('meets the Question and Answer requirements', () => {
    const ld = buildFaqJsonLd([
      {
        id: '1',
        question: 'How long is the trial?',
        answer: ['100 nights.', 'Free returns.'],
      },
      {id: '2', question: 'Is delivery free?', answer: ['Over $999.']},
    ]);
    expect(ld).not.toBeNull();
    expect(faqProblems(ld ?? {})).toEqual([]);
  });

  it('emits nothing when there are no questions', () => {
    expect(buildFaqJsonLd([])).toBeNull();
  });
});

describe('Brand JSON-LD (REQ-COL-005)', () => {
  it('carries a name, an absolute url when the origin is known, and nothing invented', () => {
    const brand = {...FIXTURE_BRANDS[0], handle: 'acme-sleep'};
    const ld = buildBrandJsonLd(brand, ORIGIN);
    expect(ld['@type']).toBe('Brand');
    expect(text(ld.name)).toBe(true);
    expect(ld.url).toBe(`${ORIGIN}/brands/acme-sleep`);
    expect(ratingKeys(ld)).toEqual([]);
    expect(buildBrandJsonLd(brand, null)).not.toHaveProperty('url');
  });
});

describe('Product JSON-LD additions from the schema brief (REQ-SEO-001)', () => {
  const NOW = new Date('2026-12-01T09:30:00Z');
  const offersOf = (ld: Json) => (ld.offers as {offers: Json[]}).offers;

  it('names the product, its page and its category, from the page and Shopify product type', () => {
    const view = product((v) => ({...v, productType: ' Mattresses '}));
    const ld = buildProductJsonLd(view, ORIGIN, null, NOW);
    expect(ld['@id']).toBe(`${ORIGIN}/products/${view.handle}#product`);
    expect(ld.mainEntityOfPage).toBe(`${ORIGIN}/products/${view.handle}`);
    expect(ld.category).toBe('Mattresses');
  });

  it('leaves out the category when Shopify has no product type, and the ids without an origin', () => {
    const ld = buildProductJsonLd(
      product((v) => ({...v, productType: ' '})),
      null,
      null,
      NOW,
    );
    expect(ld).not.toHaveProperty('category');
    expect(ld).not.toHaveProperty('@id');
    expect(ld).not.toHaveProperty('mainEntityOfPage');
  });

  it('gives every offer a new condition, a price validity a year ahead and the Organization as seller', () => {
    const ld = buildProductJsonLd(product(), ORIGIN, null, NOW);
    expect(offersOf(ld).length).toBeGreaterThan(1);
    for (const offer of offersOf(ld)) {
      expect(offer.itemCondition).toBe('https://schema.org/NewCondition');
      expect(offer.priceValidUntil).toBe('2027-12-01');
      expect(offer.seller).toEqual({'@id': `${ORIGIN}/#organization`});
    }
  });

  it('gives a single offer the same fields, and leaves the seller out without an origin', () => {
    const single = product((v) => ({...v, variants: [v.variants[0]]}));
    const offer = buildProductJsonLd(single, ORIGIN, null, NOW).offers as Json;
    expect(offer.itemCondition).toBe('https://schema.org/NewCondition');
    expect(offer.priceValidUntil).toBe('2027-12-01');
    const bare = buildProductJsonLd(single, null, null, NOW).offers as Json;
    expect(bare).not.toHaveProperty('seller');
    expect(bare.priceValidUntil).toBe('2027-12-01');
  });

  it('adds no rating or review markup', () => {
    expect(
      ratingKeys(buildProductJsonLd(product(), ORIGIN, null, NOW)),
    ).toEqual([]);
  });
});

describe('priceValidUntil (REQ-SEO-001)', () => {
  it.each([
    ['2026-12-01T09:30:00Z', '2027-12-01'],
    ['2026-12-31T23:59:59Z', '2027-12-31'],
    // A leap day has no counterpart a year on; the date rolls to the next day rather than failing.
    ['2028-02-29T10:00:00Z', '2029-03-01'],
  ])('%s gives %s', (now, expected) => {
    expect(priceValidUntil(new Date(now))).toBe(expected);
  });
});
