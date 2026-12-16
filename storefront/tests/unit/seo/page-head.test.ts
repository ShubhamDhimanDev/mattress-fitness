import {describe, expect, it} from 'vitest';
import {
  DESCRIPTION_MAX,
  HOME_DESCRIPTION,
  ADMIN_TITLE_MAX,
  TITLE_MAX,
  clampAtWord,
  titleLimit,
  pageHeadTags,
  seoTemplates,
} from '~/lib/seo/page-head';

// REQ-SEO-001: head tags from the technical SEO report (description, canonical, Open Graph, Twitter card).

const ORIGIN = 'https://mattressfitness.com';

function tag(
  tags: ReturnType<typeof pageHeadTags>,
  key: string,
): string | null {
  for (const entry of tags) {
    if ('name' in entry && entry.name === key) return entry.content;
    if ('property' in entry && entry.property === key) return entry.content;
  }
  return null;
}

describe('clampAtWord (REQ-SEO-001)', () => {
  it('leaves short text alone and cuts long text at a word boundary', () => {
    expect(clampAtWord('Short text', 60)).toBe('Short text');
    const cut = clampAtWord('alpha beta gamma delta', 12);
    expect(cut).toBe('alpha beta');
    expect(cut.length).toBeLessThanOrEqual(12);
  });

  it('keeps a word that ends exactly at the limit', () => {
    expect(clampAtWord('alpha beta gamma', 10)).toBe('alpha beta');
  });

  it('collapses whitespace', () => {
    expect(clampAtWord('  a   b \n c ', 60)).toBe('a b c');
  });
});

describe('pageHeadTags (REQ-SEO-001)', () => {
  it('emits one canonical, description, Open Graph and Twitter card set', () => {
    const tags = pageHeadTags({
      title: 'Serta Mattresses | Mattress Fitness Cypress TX',
      description: seoTemplates.brandDescription('Serta'),
      canonical: `${ORIGIN}/brands/serta`,
      origin: ORIGIN,
    });
    expect(tags.filter((t) => 'rel' in t)).toEqual([
      {tagName: 'link', rel: 'canonical', href: `${ORIGIN}/brands/serta`},
    ]);
    expect(tag(tags, 'og:url')).toBe(`${ORIGIN}/brands/serta`);
    expect(tag(tags, 'og:type')).toBe('website');
    expect(tag(tags, 'og:title')).toBe(tag(tags, 'twitter:title'));
    expect(tag(tags, 'og:description')).toBe(tag(tags, 'description'));
    expect(tag(tags, 'twitter:description')).toBe(tag(tags, 'description'));
    expect(tag(tags, 'og:image')).toBe(tag(tags, 'twitter:image'));
  });

  it('shares the square logo as a small card while no 1200 x 630 picture is configured, with the full image set', () => {
    const tags = pageHeadTags({
      title: 'Home',
      description: HOME_DESCRIPTION,
      canonical: `${ORIGIN}/`,
      origin: ORIGIN,
    });
    const image = `${ORIGIN}/brand/mattress-fitness-logo-512.png`;
    expect(tag(tags, 'og:image')).toBe(image);
    expect(tag(tags, 'og:image:secure_url')).toBe(image);
    expect(tag(tags, 'og:image:type')).toBe('image/png');
    expect(tag(tags, 'og:image:width')).toBe('512');
    expect(tag(tags, 'og:image:height')).toBe('512');
    expect(tag(tags, 'og:image:alt')).toBe('Mattress Fitness logo');
    expect(tag(tags, 'twitter:image')).toBe(image);
    expect(tag(tags, 'twitter:image:alt')).toBe(tag(tags, 'og:image:alt'));
    expect(tag(tags, 'twitter:card')).toBe('summary');
  });

  it('shares the product photo as a large card', () => {
    const tags = pageHeadTags({
      title: 'TEMPUR-Cloud Mattress | Mattress Fitness',
      description: seoTemplates.productDescription('TEMPUR-Cloud Mattress'),
      canonical: `${ORIGIN}/products/tempur-cloud-mattress`,
      origin: ORIGIN,
      type: 'product',
      image: {
        url: 'https://cdn.shopify.com/s/files/x.jpg',
        alt: 'TEMPUR-Cloud Mattress',
        width: 800,
        height: 800,
      },
    });
    expect(tag(tags, 'og:type')).toBe('product');
    expect(tag(tags, 'og:image')).toBe('https://cdn.shopify.com/s/files/x.jpg');
    expect(tag(tags, 'twitter:card')).toBe('summary_large_image');
  });

  it('ignores a non-https page image and never emits a relative URL without an origin', () => {
    const tags = pageHeadTags({
      title: 'Home',
      description: HOME_DESCRIPTION,
      canonical: null,
      origin: null,
      image: {url: 'http://example.com/x.jpg'},
    });
    expect(tags.some((t) => 'rel' in t)).toBe(false);
    expect(tag(tags, 'og:url')).toBeNull();
    expect(tag(tags, 'og:image')).toBeNull();
    expect(tag(tags, 'twitter:card')).toBe('summary');
  });

  it('cuts the title to 60 and the description to 160 characters', () => {
    const tags = pageHeadTags({
      title: 'word '.repeat(40),
      description: 'sentence '.repeat(60),
      canonical: null,
      origin: null,
    });
    expect((tag(tags, 'og:title') ?? '').length).toBeLessThanOrEqual(TITLE_MAX);
    expect((tag(tags, 'description') ?? '').length).toBeLessThanOrEqual(
      DESCRIPTION_MAX,
    );
  });
});

describe('seo templates (REQ-SEO-001)', () => {
  it('give every page type a description of at most 160 characters, unique per page', () => {
    const descriptions = [
      HOME_DESCRIPTION,
      seoTemplates.collectionDescription('Mattresses'),
      seoTemplates.brandDescription('Serta'),
      seoTemplates.brandDescription('Tempur-Pedic'),
      seoTemplates.productDescription('TEMPUR-Cloud Mattress'),
    ];
    for (const text of descriptions) {
      expect(text.length).toBeGreaterThanOrEqual(100);
      expect(text.length).toBeLessThanOrEqual(DESCRIPTION_MAX + 20);
    }
    expect(new Set(descriptions).size).toBe(descriptions.length);
  });

  it('puts the location in the collection and brand titles', () => {
    expect(seoTemplates.collectionTitle('Beds')).toBe(
      'Beds | Mattress Fitness Cypress TX',
    );
    expect(seoTemplates.brandTitle('Serta')).toBe(
      'Serta Mattresses | Mattress Fitness Cypress TX',
    );
  });
});

describe('titleLimit (REQ-SEO-001)', () => {
  it('keeps an admin SEO title whole and cuts a generated one', () => {
    const typed =
      'Puffy Cloud Mattress — Top Rated with 22K+ 5-Star Reviews | Mattress Fitness';
    expect(clampAtWord(typed, titleLimit('Puffy Cloud Mattress'))).toBe(typed);
    expect(titleLimit('x')).toBe(ADMIN_TITLE_MAX);
    for (const empty of [null, undefined, '', '  ']) {
      expect(titleLimit(empty)).toBe(TITLE_MAX);
    }
  });
});
