// Shared head tags for indexable pages (technical SEO report, sections 4 to 6, 9 and 10; REQ-SEO-001).
//
// One function builds the description, canonical link, Open Graph and Twitter card tags for a page, so a route's
// `meta` only supplies its title, description, canonical URL and image. Pure: no framework imports. Text is cut at a
// word boundary (generated titles to 60 characters, descriptions to 160) so a tag never ends mid-word. A title typed in
// Shopify admin is shown as written (owner, 2026-12-16): see `titleLimit`.

import {BUSINESS_PHONE} from '~/lib/business';
import {BRAND_NAME, DEFAULT_SHARE_IMAGE, logoPath} from '~/lib/brand';
import type {MetaTag} from '~/lib/pages/content-pages-seo';

export const TITLE_MAX = 60;
export const DESCRIPTION_MAX = 160;

/** Only stops a runaway value in an admin SEO title. */
export const ADMIN_TITLE_MAX = 120;

const LOCATION = 'Cypress, TX';

/** The length limit for a page title: the longer one when the title was typed in Shopify admin. */
export function titleLimit(adminTitle: string | null | undefined): number {
  return adminTitle?.trim() ? ADMIN_TITLE_MAX : TITLE_MAX;
}

/** Cuts at a word boundary so a tag never ends mid-word. */
export function clampAtWord(text: string, max: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  return clean
    .slice(0, max + 1)
    .replace(/\s+\S*$/, '')
    .trim();
}

/** The home page's description (150 characters), also the fallback for pages with nothing better. */
export const HOME_DESCRIPTION =
  'Shop Serta, Sealy, Tempur-Pedic, Beautyrest and more at Mattress Fitness in Cypress, TX. Take the sleep quiz or visit our store to try beds in person.';

/** Title and description templates per page type; the page's own admin-written SEO fields win over them. */
export const seoTemplates = {
  collectionTitle: (title: string) => `${title} | ${BRAND_NAME} Cypress TX`,
  brandTitle: (name: string) => `${name} Mattresses | ${BRAND_NAME} Cypress TX`,
  collectionDescription: (title: string) =>
    `Shop ${title.toLowerCase()} at ${BRAND_NAME} in ${LOCATION}. Compare sizes, feels and prices, or call ${BUSINESS_PHONE.display} for help choosing.`,
  brandDescription: (name: string) =>
    `Shop ${name} mattresses at ${BRAND_NAME} in ${LOCATION}. Compare feels and sizes, see current deals and try beds in our store.`,
  productDescription: (title: string) =>
    `Shop the ${title} at ${BRAND_NAME} in ${LOCATION}. Check sizes, feel and current pricing, then call ${BUSINESS_PHONE.display} or visit our store.`,
  genericDescription: (title: string) =>
    `${title} at ${BRAND_NAME} in ${LOCATION}. Shop mattresses, bases and bedding, or call ${BUSINESS_PHONE.display} and visit our store to try beds in person.`,
} as const;

export type ShareImage = {
  /** Absolute https URL. */
  readonly url: string;
  readonly alt?: string | null;
  readonly width?: number | null;
  readonly height?: number | null;
  /** MIME type, when known (the bundled share image). */
  readonly type?: string | null;
};

export type PageHeadInput = {
  /** The full document title (the caller has added the site name). Cut to `titleMax`. */
  readonly title: string;
  /** Default `TITLE_MAX`; pass `titleLimit(seoTitle)` for a page with an admin SEO title. */
  readonly titleMax?: number;
  readonly description: string;
  /** Absolute canonical URL; null without a configured site origin (then no canonical and no og:url). */
  readonly canonical: string | null;
  /** The site origin, to make the bundled share image absolute; null leaves it out. */
  readonly origin: string | null;
  /** The page's own picture (the product photo); the bundled share image stands in otherwise. */
  readonly image?: ShareImage | null;
  readonly type?: 'website' | 'product';
};

function isHttps(url: string): boolean {
  return /^https:\/\//i.test(url);
}

/** The picture to share: the page's own, else the bundled one, else the logo; null when none is an absolute URL. */
function resolveImage(
  image: ShareImage | null | undefined,
  origin: string | null,
): {image: ShareImage; large: boolean} | null {
  if (image && isHttps(image.url)) return {image, large: true};
  if (origin === null) return null;
  if (DEFAULT_SHARE_IMAGE) {
    return {
      image: {
        url: `${origin}${DEFAULT_SHARE_IMAGE.path}`,
        alt: DEFAULT_SHARE_IMAGE.alt,
        width: DEFAULT_SHARE_IMAGE.width,
        height: DEFAULT_SHARE_IMAGE.height,
        type: DEFAULT_SHARE_IMAGE.type,
      },
      large: true,
    };
  }
  // No 1200 x 630 picture has been supplied yet (see DEFAULT_SHARE_IMAGE in lib/brand.ts): the square logo, as a small card.
  return {
    image: {
      url: `${origin}${logoPath(512)}`,
      alt: `${BRAND_NAME} logo`,
      width: 512,
      height: 512,
      type: 'image/png',
    },
    large: false,
  };
}

/** The absolute URL of the picture shared for the site as a whole (also the structured data's `image`). */
export function defaultShareImageUrl(origin: string): string {
  const picture = resolveImage(null, origin);
  return picture?.image.url ?? `${origin}${logoPath(512)}`;
}

/** Description, canonical, Open Graph and Twitter tags for one page. The title tag itself stays the route's job. */
export function pageHeadTags(input: PageHeadInput): MetaTag[] {
  const title = clampAtWord(input.title, input.titleMax ?? TITLE_MAX);
  const description = clampAtWord(input.description, DESCRIPTION_MAX);
  const picture = resolveImage(input.image, input.origin);
  const alt = picture?.image.alt ? clampAtWord(picture.image.alt, 300) : '';

  return [
    {name: 'description', content: description},
    ...(input.canonical
      ? [
          {tagName: 'link', rel: 'canonical', href: input.canonical} as const,
          {property: 'og:url', content: input.canonical},
        ]
      : []),
    {property: 'og:type', content: input.type ?? 'website'},
    {property: 'og:site_name', content: BRAND_NAME},
    {property: 'og:locale', content: 'en_US'},
    {property: 'og:title', content: title},
    {property: 'og:description', content: description},
    ...(picture
      ? [
          {property: 'og:image', content: picture.image.url},
          // Some scrapers read this tag instead of og:image; only for https (the dev origin is http).
          ...(isHttps(picture.image.url)
            ? [{property: 'og:image:secure_url', content: picture.image.url}]
            : []),
          ...(picture.image.type
            ? [{property: 'og:image:type', content: picture.image.type}]
            : []),
          ...(picture.image.width
            ? [
                {
                  property: 'og:image:width',
                  content: String(picture.image.width),
                },
              ]
            : []),
          ...(picture.image.height
            ? [
                {
                  property: 'og:image:height',
                  content: String(picture.image.height),
                },
              ]
            : []),
          ...(alt ? [{property: 'og:image:alt', content: alt}] : []),
        ]
      : []),
    {
      name: 'twitter:card',
      content: picture?.large ? 'summary_large_image' : 'summary',
    },
    {name: 'twitter:title', content: title},
    {name: 'twitter:description', content: description},
    ...(picture ? [{name: 'twitter:image', content: picture.image.url}] : []),
    ...(picture && alt ? [{name: 'twitter:image:alt', content: alt}] : []),
  ];
}
