import {describe, expect, it} from 'vitest';
import {BUSINESS_PHONE} from '~/lib/business';
import {normalizeUsPhone} from '~/lib/phone';
import {buildHomeJsonLd, organizationId} from '~/lib/seo/organization';

// REQ-SEO-001: the home page's Organization, WebSite and FurnitureStore (SEO agency schema brief, 2026-12-01).

type Json = Record<string, unknown>;
const ORIGIN = 'https://mattressfitness.com';

function graph(origin: string | null = ORIGIN): Json[] {
  const ld = buildHomeJsonLd(origin);
  return ((ld?.['@graph'] ?? []) as Json[]).slice();
}
const byType = (type: string): Json => {
  const found = graph().find((node) => node['@type'] === type);
  if (!found) throw new Error(`no ${type}`);
  return found;
};

describe('buildHomeJsonLd (REQ-SEO-001)', () => {
  it('is omitted without a site origin: ids and urls must be absolute (P-L2)', () => {
    expect(buildHomeJsonLd(null)).toBeNull();
    expect(buildHomeJsonLd('')).toBeNull();
  });

  it('has the three linked nodes with the ids the brief fixes', () => {
    const ld = buildHomeJsonLd(ORIGIN);
    expect(ld?.['@context']).toBe('https://schema.org');
    expect(graph().map((node) => [node['@type'], node['@id']])).toEqual([
      ['Organization', `${ORIGIN}/#organization`],
      ['WebSite', `${ORIGIN}/#website`],
      ['FurnitureStore', `${ORIGIN}/#store`],
    ]);
    expect(organizationId(ORIGIN)).toBe(`${ORIGIN}/#organization`);
    expect(byType('WebSite').publisher).toEqual({
      '@id': `${ORIGIN}/#organization`,
    });
    expect(byType('FurnitureStore').parentOrganization).toEqual({
      '@id': `${ORIGIN}/#organization`,
    });
  });

  it('describes the organization: name, phone, wordmark at its real size and the two social pages', () => {
    const org = byType('Organization');
    expect(org.name).toBe('Mattress Fitness');
    expect(org.url).toBe(`${ORIGIN}/`);
    expect(org.telephone).toBe('+1-281-758-5279');
    expect(org.logo).toEqual({
      '@type': 'ImageObject',
      url: `${ORIGIN}/brand/mattress-fitness-wordmark-512.png`,
      width: 512,
      height: 66,
    });
    expect(org.sameAs).toEqual([
      'https://www.instagram.com/mattressfitnesss/',
      'https://www.facebook.com/people/Mattress-Fitness/61594713239805/',
    ]);
  });

  it('puts the store on the map: address, coordinates, directions link and areas served', () => {
    const store = byType('FurnitureStore');
    expect(store.address).toEqual({
      '@type': 'PostalAddress',
      streetAddress: '24324 Northwest Freeway, Suite 200',
      addressLocality: 'Cypress',
      addressRegion: 'TX',
      postalCode: '77429',
      addressCountry: 'US',
    });
    expect(store.geo).toEqual({
      '@type': 'GeoCoordinates',
      latitude: 29.956102,
      longitude: -95.67583,
    });
    expect(store.hasMap).toBe(
      'https://www.google.com/maps/dir/?api=1&destination=29.956102,-95.675830',
    );
    expect(store.telephone).toBe('+1-281-758-5279');
    expect(store.priceRange).toBe('$$');
    expect(store.currenciesAccepted).toBe('USD');
    expect(store.areaServed).toEqual([
      {'@type': 'City', name: 'Cypress'},
      {'@type': 'City', name: 'Houston'},
    ]);
    expect(String(store.description)).toContain('24324 Northwest Freeway');
  });

  it('states the hours as the brief gives them: Monday to Saturday 10 to 8, Sunday 11 to 6', () => {
    expect(byType('FurnitureStore').openingHoursSpecification).toEqual([
      {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: [
          'Monday',
          'Tuesday',
          'Wednesday',
          'Thursday',
          'Friday',
          'Saturday',
        ],
        opens: '10:00',
        closes: '20:00',
      },
      {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: 'Sunday',
        opens: '11:00',
        closes: '18:00',
      },
    ]);
  });

  it('shares the site picture: the square logo until the 1200 x 630 photo is configured', () => {
    expect(byType('Organization').image).toBe(
      `${ORIGIN}/brand/mattress-fitness-logo-512.png`,
    );
    expect(byType('FurnitureStore').image).toBe(byType('Organization').image);
  });

  it('keeps every url absolute https and draws only on the shared business data', () => {
    const urls =
      JSON.stringify(graph()).match(/"(?:url|logo|image|hasMap)":"[^"]*"/g) ??
      [];
    expect(urls.length).toBeGreaterThan(5);
    for (const entry of urls) expect(entry).toMatch(/":"https:\/\//);
  });

  it('writes the phone in the form the brief uses, derived from the one support number', () => {
    const e164 = normalizeUsPhone(BUSINESS_PHONE.display)?.e164 ?? '';
    expect(byType('Organization').telephone).toBe(
      `+1-${e164.slice(2, 5)}-${e164.slice(5, 8)}-${e164.slice(8)}`,
    );
  });

  it('carries no rating or review markup', () => {
    expect(JSON.stringify(buildHomeJsonLd(ORIGIN))).not.toMatch(
      /aggregateRating|ratingValue|reviewCount|"review"/,
    );
  });
});
