// The business's structured data (schema brief from the SEO agency, 2026-12-01; REQ-SEO-001). Pure: no framework
// imports. The home page emits an Organization, a WebSite and a FurnitureStore, linked by `@id`, so Google reads
// one business; product pages point their offers' `seller` at the Organization. Every value comes from lib/business.ts
// and lib/brand.ts, so the markup cannot drift from what the pages show. Without a site origin there is no markup:
// `@id` and `url` must be absolute, and a relative one is invalid.

import {
  BUSINESS_ADDRESS,
  BUSINESS_HOURS,
  BUSINESS_PHONE,
  BUSINESS_POSITION,
  SOCIAL_LINKS,
  directionsUrl,
} from '~/lib/business';
import {BRAND_NAME, wordmarkPath} from '~/lib/brand';
import {defaultShareImageUrl} from '~/lib/seo/page-head';

type JsonLd = Record<string, unknown>;

/** The `@id` of the Organization; the product offers' `seller` refers to it. */
export function organizationId(origin: string): string {
  return `${origin}/#organization`;
}

/** `tel:+12817585279` as `+1-281-758-5279`, the form the brief uses; anything else is passed on without `tel:`. */
function schemaPhone(href: string): string {
  const match = /^tel:\+1(\d{3})(\d{3})(\d{4})$/.exec(href);
  return match
    ? `+1-${match[1]}-${match[2]}-${match[3]}`
    : href.replace(/^tel:/, '');
}

// The wordmark file is 512 x 66 (the header logo's source); the markup states its real size.
const LOGO_WIDTH = 512;
const LOGO_HEIGHT = 66;

const STORE_DESCRIPTION = `${BRAND_NAME} is a mattress store at ${BUSINESS_ADDRESS.street} in Cypress, Texas. We carry Serta, Sealy, Tempur-Pedic, Beautyrest, Stearns and Foster, Casper, Helix, Puffy, Brooklyn Bedding, Molecule, Aireloom, Kingsdown and Skechers mattresses powered by Serta, along with adjustable bases, box springs, bedding and furniture.`;

/** The home page's Organization + WebSite + FurnitureStore graph, or null without a site origin. */
export function buildHomeJsonLd(origin: string | null): JsonLd | null {
  if (!origin) return null;
  const organization = organizationId(origin);
  const image = defaultShareImageUrl(origin);
  const logo = `${origin}${wordmarkPath(512)}`;
  const phone = schemaPhone(BUSINESS_PHONE.href);
  const home = `${origin}/`;

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': organization,
        name: BRAND_NAME,
        url: home,
        telephone: phone,
        image,
        logo: {
          '@type': 'ImageObject',
          url: logo,
          width: LOGO_WIDTH,
          height: LOGO_HEIGHT,
        },
        sameAs: SOCIAL_LINKS.map((link) => link.href),
      },
      {
        '@type': 'WebSite',
        '@id': `${origin}/#website`,
        url: home,
        name: BRAND_NAME,
        inLanguage: 'en-US',
        publisher: {'@id': organization},
      },
      {
        '@type': 'FurnitureStore',
        '@id': `${origin}/#store`,
        name: BRAND_NAME,
        url: home,
        parentOrganization: {'@id': organization},
        image,
        logo,
        telephone: phone,
        priceRange: '$$',
        currenciesAccepted: 'USD',
        description: STORE_DESCRIPTION,
        address: {
          '@type': 'PostalAddress',
          streetAddress: BUSINESS_ADDRESS.street,
          addressLocality: BUSINESS_ADDRESS.city,
          addressRegion: BUSINESS_ADDRESS.region,
          postalCode: BUSINESS_ADDRESS.postalCode,
          addressCountry: 'US',
        },
        geo: {
          '@type': 'GeoCoordinates',
          latitude: Number(BUSINESS_POSITION.lat.toFixed(6)),
          longitude: Number(BUSINESS_POSITION.lng.toFixed(6)),
        },
        hasMap: directionsUrl(),
        areaServed: [
          {'@type': 'City', name: 'Cypress'},
          {'@type': 'City', name: 'Houston'},
        ],
        openingHoursSpecification: BUSINESS_HOURS.map((hours) => ({
          '@type': 'OpeningHoursSpecification',
          dayOfWeek: hours.days.length === 1 ? hours.days[0] : [...hours.days],
          opens: hours.opens,
          closes: hours.closes,
        })),
      },
    ],
  };
}
