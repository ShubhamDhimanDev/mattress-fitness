// Structured data (REQ-PDP-002, REQ-COL-004). Built from the same view models the page renders, so the
// markup cannot drift from the visible content. The objects go to React Router's `meta` as
// `script:ld+json`, which serialises them safely; no HTML string is ever assembled here.
//
// aggregateRating is emitted only from a reviews provider's own exact numbers (REQ-PDP-005): with reviews off, no reviews,
// an unreachable provider or an inexact count there is none, because rating markup without real reviews is a policy
// violation. Individual `review` objects are not emitted.

import {centsOf} from '~/lib/shopify/common';
import {selectionToSearch} from '~/lib/shopify/variant-selection';
import {fromCents} from '~/lib/money';
import type {ReviewsAggregate} from '~/lib/reviews/provider';
import {organizationId} from '~/lib/seo/organization';
import type {FaqView, ProductPageView, VariantView} from '~/lib/shopify/types';

type JsonLd = Record<string, unknown>;

const IN_STOCK = 'https://schema.org/InStock';
const OUT_OF_STOCK = 'https://schema.org/OutOfStock';
const NEW_CONDITION = 'https://schema.org/NewCondition';

/** Google stops showing a price once `priceValidUntil` passes, so it is a year from the page's own render, never fixed. */
export function priceValidUntil(now: Date): string {
  const until = new Date(now);
  until.setUTCFullYear(until.getUTCFullYear() + 1);
  return until.toISOString().slice(0, 10);
}

function offerFor(
  product: ProductPageView,
  variant: VariantView,
  origin: string | null,
  validUntil: string,
): JsonLd | null {
  const cents = centsOf(variant.price);
  if (cents === null) return null;
  const search = selectionToSearch(variant.selectedOptions);
  return {
    '@type': 'Offer',
    ...(variant.sku ? {sku: variant.sku} : {}),
    // `url` is optional on an Offer; a relative one is invalid, so without an origin it is left out.
    ...(origin
      ? {
          url: `${origin}/products/${product.handle}${search ? `?${search}` : ''}`,
        }
      : {}),
    price: fromCents(cents),
    priceCurrency: 'USD',
    availability: variant.available ? IN_STOCK : OUT_OF_STOCK,
    itemCondition: NEW_CONDITION,
    priceValidUntil: validUntil,
    // The Organization defined on the home page; an `@id` must be absolute, so none without an origin.
    ...(origin ? {seller: {'@id': organizationId(origin)}} : {}),
  };
}

function hasRealRating(
  rating: ReviewsAggregate | null,
): rating is ReviewsAggregate {
  return (
    rating !== null &&
    rating.exact &&
    Number.isInteger(rating.count) &&
    rating.count > 0 &&
    rating.average >= 1 &&
    rating.average <= 5
  );
}

/**
 * `origin` is the configured site origin; null (or empty) when none is configured, in which case the absolute
 * `url` fields are left out rather than emitted as relative paths (P-L2). `rating` is the reviews provider's aggregate,
 * or null when there is none.
 */
export function buildProductJsonLd(
  product: ProductPageView,
  origin: string | null,
  rating: ReviewsAggregate | null = null,
  now: Date = new Date(),
): JsonLd {
  const validUntil = priceValidUntil(now);
  const offers = product.variants.flatMap((variant) => {
    const offer = offerFor(product, variant, origin, validUntil);
    return offer ? [offer] : [];
  });
  const prices = product.variants
    .map((variant) => centsOf(variant.price))
    .filter((cents): cents is number => cents !== null);

  const description =
    product.seoDescription ?? product.description.join(' ').slice(0, 5000);
  // A Brand without a name is invalid markup, so a product with neither a brand entry nor a vendor has none.
  const brandName = product.brand?.name.trim() || product.vendor.trim();

  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    ...(origin ? {'@id': `${origin}/products/${product.handle}#product`} : {}),
    ...(origin
      ? {mainEntityOfPage: `${origin}/products/${product.handle}`}
      : {}),
    name: product.title,
    ...(origin ? {url: `${origin}/products/${product.handle}`} : {}),
    ...(product.productType.trim()
      ? {category: product.productType.trim()}
      : {}),
    ...(description ? {description} : {}),
    ...(product.images.length > 0
      ? {image: product.images.map((image) => image.url)}
      : {}),
    ...(brandName ? {brand: {'@type': 'Brand', name: brandName}} : {}),
    ...(hasRealRating(rating)
      ? {
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: rating.average,
            reviewCount: rating.count,
            bestRating: 5,
            worstRating: 1,
          },
        }
      : {}),
    ...(offers.length === 1
      ? {offers: offers[0]}
      : offers.length > 1
        ? {
            offers: {
              '@type': 'AggregateOffer',
              priceCurrency: 'USD',
              lowPrice: fromCents(Math.min(...prices)),
              highPrice: fromCents(Math.max(...prices)),
              offerCount: offers.length,
              offers,
            },
          }
        : {}),
  };
}

export type BreadcrumbEntry = {readonly name: string; readonly path: string};

/**
 * BreadcrumbList markup, or null without a site origin: Google requires absolute item URLs, and a relative one
 * is invalid markup, so no script is emitted then (the visible breadcrumb is unaffected).
 */
export function buildBreadcrumbJsonLd(
  entries: readonly BreadcrumbEntry[],
  origin: string | null,
): JsonLd | null {
  if (!origin) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: entries.map((entry, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: entry.name,
      item: `${origin}${entry.path}`,
    })),
  };
}

/** FAQPage markup, or null when there is nothing to describe (then no script is emitted). */
export function buildFaqJsonLd(faqs: readonly FaqView[]): JsonLd | null {
  if (faqs.length === 0) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: {'@type': 'Answer', text: faq.answer.join('\n\n')},
    })),
  };
}
