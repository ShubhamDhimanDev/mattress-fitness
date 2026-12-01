import {describe, expect, it} from 'vitest';
import {
  applySitemapListing,
  dropProductEntries,
  isEmptySitemapBody,
  EMPTY_SITEMAP_MARKER,
} from '~/lib/seo/sitemap';
import {offerOnlyHandlesFrom} from '~/lib/shopify/offer-only';

// Security review K-L3 and K-L9: offer-only products stay out of the sitemap; an empty page is detectable.

const block = (handle: string) =>
  `<url>\n  <loc>https://www.example.com/products/${handle}</loc>\n  <lastmod>2026-10-01T10:00:00Z</lastmod>\n</url>`;
const xml = (...handles: string[]) =>
  `<?xml version="1.0"?><urlset>${handles.map(block).join('\n')}</urlset>`;

describe('dropProductEntries', () => {
  it('removes exactly the listed handles, keeping lookalikes and other entries', () => {
    const out = dropProductEntries(
      xml('a', 'plan', 'plan-2', 'b'),
      new Set(['plan']),
    );
    expect(out).toContain('/products/a<');
    expect(out).toContain('/products/plan-2<');
    expect(out).toContain('/products/b<');
    expect(out).not.toContain('/products/plan<');
    expect(out.match(/<url>/g)).toHaveLength(3);
  });

  it('matches encoded handles and ignores a hostile one', () => {
    const out = dropProductEntries(
      xml('matelas-%C3%A9t%C3%A9', 'ok'),
      new Set(['matelas-été', '</url><url>']),
    );
    expect(out).not.toContain('matelas');
    expect(out).toContain('/products/ok<');
  });

  it('returns the input untouched when nothing is excluded', () => {
    const input = xml('a');
    expect(dropProductEntries(input, new Set())).toBe(input);
  });
});

describe('empty page marker', () => {
  it('is recognised in the body Hydrogen writes for a page without items', () => {
    expect(
      isEmptySitemapBody(
        `<url><loc>https://x.test${EMPTY_SITEMAP_MARKER}</loc></url>`,
      ),
    ).toBe(true);
    expect(isEmptySitemapBody(xml('a'))).toBe(false);
  });
});

describe('offerOnlyHandlesFrom', () => {
  it('collects handles and tolerates missing data', () => {
    expect(
      offerOnlyHandlesFrom({
        products: {nodes: [{handle: 'a'}, {handle: ''}, {handle: 'b'}]},
      }),
    ).toEqual(new Set(['a', 'b']));
    expect(offerOnlyHandlesFrom(null)).toEqual(new Set());
    expect(offerOnlyHandlesFrom(undefined)).toEqual(new Set());
  });
});

// REQ-SEO-001: the sitemap matches the owner's list (2026-12-01): category collections only, two pages excluded.
const entries = (type: string, ...handles: string[]) =>
  `<?xml version="1.0"?><urlset>${handles
    .map((h) => `<url><loc>https://www.example.com/${type}/${h}</loc></url>`)
    .join('\n')}</urlset>`;
const listed = (out: string) =>
  [...out.matchAll(/<loc>[^<]*\/([^/<]+)<\/loc>/g)].map((m) => m[1]);

describe('applySitemapListing (REQ-SEO-001)', () => {
  it('lists only the four category collections, not brand collections or frontpage', () => {
    const out = applySitemapListing(
      'collections',
      entries(
        'collections',
        'frontpage',
        'mattresses',
        'serta',
        'tempur',
        'foundations-and-bases',
        'furniture',
        'bedding',
        'mattresses-sale',
      ),
    );
    expect(listed(out)).toEqual([
      'mattresses',
      'foundations-and-bases',
      'furniture',
      'bedding',
    ]);
  });

  it('drops the contact and data-sharing pages and keeps every other page', () => {
    const out = applySitemapListing(
      'pages',
      entries(
        'pages',
        'contact',
        'data-sharing-opt-out',
        'website-accessibility',
        'submission-policy',
        'contact-us',
      ),
    );
    expect(listed(out)).toEqual([
      'website-accessibility',
      'submission-policy',
      'contact-us',
    ]);
  });

  it('leaves products and articles untouched', () => {
    const products = entries('products', 'a', 'b');
    expect(applySitemapListing('products', products)).toBe(products);
    const articles = entries('blogs', 'news/x');
    expect(applySitemapListing('articles', articles)).toBe(articles);
  });
});
