import {
  offerTagsForProduct,
  tagProducts,
} from '~/lib/offers-runtime/card-tags-server';
import {Analytics} from '~/lib/hydrogen/analytics';
import {
  useLoaderData,
  useSearchParams,
  type ShouldRevalidateFunction,
} from 'react-router';
import type {Route} from './+types/products.$handle';
import {formatPageTitle} from '~/components/layout/documentTitle';
import {useAside} from '~/components/Aside';
import {FrequentlyBoughtTogether} from '~/components/product/FrequentlyBoughtTogether';
import {ProductBuyBox} from '~/components/product/ProductBuyBox';
import {ProductGallery} from '~/components/product/ProductGallery';
import {PRODUCT_END_ID} from '~/components/product/sticky-add-bar';
import {ProductSections} from '~/components/product/ProductSections';
import {Breadcrumb} from '~/components/ui/Breadcrumb';
import {buildBreadcrumbJsonLd, buildProductJsonLd} from '~/lib/shopify/jsonld';
import {loadBrandsIndex} from '~/lib/shopify/brand-data';
import {resolveBrandLink} from '~/lib/shopify/brand-link';
import {loadReviewsPageState} from '~/lib/reviews/page';
import {loadProductPage} from '~/lib/shopify/product-data';
import {loadExtendEligibilityByHandle} from '~/lib/shopify/protection-load';
import {
  hasDevEligibleCookie,
  protectionModeFor,
} from '~/lib/shopify/protection-mode';
import {offersConfigOf} from '~/lib/extend/runtime';
import {loadOfferOnlyHandles} from '~/lib/shopify/offer-only';
import {hasDevAddOnsCookie} from '~/lib/offers-runtime/product-addons';
import {productHasAddOns} from '~/lib/offers-runtime/product-addons-server';
import {productHasBundle} from '~/lib/offers-runtime/product-bundle-server';
import {sizeOf} from '~/lib/offers-runtime/sizes';
import {resolveSiteOrigin} from '~/lib/site-origin';
import {
  clampAtWord,
  pageHeadTags,
  seoTemplates,
  titleLimit,
} from '~/lib/seo/page-head';
import {
  parseSelectedOptions,
  selectVariant,
} from '~/lib/shopify/variant-selection';

export const meta: Route.MetaFunction = ({data}) => {
  if (!data) return [{title: formatPageTitle('Product not found')}];
  const {product} = data;
  const title = formatPageTitle(product.seoTitle ?? product.title);
  const titleMax = titleLimit(product.seoTitle);
  const photo = product.images[0];
  return [
    {title: clampAtWord(title, titleMax)},
    // Offer-only products (Extend price points, services, gifts, protectors) are not content (K-L3).
    ...(data.offerOnly ? [{name: 'robots', content: 'noindex,follow'}] : []),
    // The admin's SEO description wins; otherwise the report's template, which names the product so it is unique.
    ...pageHeadTags({
      title,
      titleMax,
      description:
        product.seoDescription ??
        seoTemplates.productDescription(product.title),
      canonical: data.canonical,
      origin: data.siteOrigin,
      type: 'product',
      // Shares show the product's own photo.
      image: photo
        ? {
            url: photo.url,
            alt: photo.altText ?? product.title,
            width: photo.width,
            height: photo.height,
          }
        : null,
    }),
    {'script:ld+json': data.productJsonLd},
    // Breadcrumb items must be absolute URLs, so without a site origin there is no breadcrumb markup.
    ...(data.breadcrumbJsonLd
      ? [{'script:ld+json': data.breadcrumbJsonLd}]
      : []),
  ];
};

/**
 * Changing the size only changes the search string; every variant is already on the page, so there is
 * nothing to refetch. Mutations (add to cart) still revalidate as usual.
 */
export const shouldRevalidate: ShouldRevalidateFunction = ({
  currentUrl,
  nextUrl,
  formMethod,
  defaultShouldRevalidate,
}) => {
  if (formMethod && formMethod !== 'GET') return defaultShouldRevalidate;
  if (currentUrl.pathname === nextUrl.pathname) return false;
  return defaultShouldRevalidate;
};

/**
 * Development only: the mock stores have no `custom.extend_category` metafield, so the e2e spec opts a page in with this
 * cookie. `import.meta.env.DEV` is false in a production build, so the branch is removed there and no request can opt in.
 */
async function protectionModeOf(
  context: Route.LoaderArgs['context'],
  request: Request,
  handle: string,
) {
  const enabled =
    offersConfigOf({env: context.env, production: import.meta.env.PROD})
      .status === 'enabled';
  if (!enabled) return protectionModeFor({enabled, eligible: false});
  const assumed =
    import.meta.env.DEV &&
    hasDevEligibleCookie(request.headers.get('Cookie') ?? '');
  const eligible = assumed
    ? true
    : await loadExtendEligibilityByHandle(context.storefront, handle);
  return protectionModeFor({enabled, eligible});
}

export async function loader({context, params, request}: Route.LoaderArgs) {
  const handle = params.handle ?? '';
  // All three reads depend on the handle only, so they start together instead of one after the other (review m7).
  // The two side reads never reject (they answer null / an empty set on failure), so a failed product read cannot
  // leave one of them as an unhandled rejection.
  //
  // Cost of an unknown handle (valid shape, no product): the reads are already in flight when the 404 is known, so
  // it makes up to three per-handle reads, but every one of them carries a cache strategy (content long, the
  // availability and category reads the 60 s priced window) and Hydrogen caches the empty answers too, so repeats of
  // the same handle cost nothing upstream. The alternative, starting the category read only after the product
  // exists, would put a serial round trip in front of every real product page to save a bounded, cached cost on
  // pages nobody should be requesting (review m7). A malformed handle never reaches any read (`isValidHandle`).
  const [result, protection, offerOnlyHandles, brands] = await Promise.all([
    loadProductPage(context.storefront, handle),
    protectionModeOf(context, request, handle),
    loadOfferOnlyHandles(context.storefront),
    // Cached for the long catalog window and never rejects (an empty list on failure): the brand link is an extra.
    // Fixtures are offered only where the brand pages themselves would show them, never in production.
    loadBrandsIndex(context.storefront, {allowFixtures: !import.meta.env.PROD}),
  ]);
  if (result.status === 'not-found') {
    throw new Response('Product not found', {status: 404});
  }
  const {product} = result;
  // Reviews (REQ-PDP-005): free when no provider is configured; otherwise a short-deadline read of the aggregate, after the
  // product is known so an unknown handle never reaches the provider.
  // The offer-rule questions share that wait: the rules are cached for a minute and never reject, so they cost the page
  // nothing once warm.
  const [reviews, hasAddOns, hasBundle, offerTags] = await Promise.all([
    loadReviewsPageState(context.env, product.handle, import.meta.env.DEV),
    productHasAddOns(context.env, product.id),
    productHasBundle(context.env, product.id),
    offerTagsForProduct(context.env, product.id),
  ]);
  // Never the request's Host (P-L2); null outside development without PUBLIC_SITE_URL: no absolute URL is then emitted.
  const siteOrigin = resolveSiteOrigin({
    env: context.env,
    requestUrl: request.url,
    isDev: import.meta.env.DEV,
  });
  return {
    product,
    // "Free Adjustable Base" / "Free Gift" tags from the Shopify gift discounts that name this product.
    offerTags,
    offerOnly: offerOnlyHandles.has(product.handle),
    // A link to the brand page, or null for plain text; it needs a brand entry behind it (REQ-COL-005).
    brandLink: resolveBrandLink({
      vendor: product.vendor,
      brand: product.brand,
      index: brands.brands,
    }),
    // The Extend flag and the product's own eligibility (P5A-05): the same for every shopper, so neither touches a
    // cache key. 'off' costs the page no request and no reserved space (NFR-002).
    protection,
    // Whether the offer rules relate foundations, bases or frames to this product (P4-03): rules only, no Shopify read,
    // the same for every shopper. The slot asks for the list itself after load (/api/product-addons). The e2e cookie
    // opts a page in during development only, because the dev server has no Admin token to read offer rules with.
    addOnsExpected:
      (import.meta.env.DEV &&
        hasDevAddOnsCookie(request.headers.get('Cookie') ?? '')) ||
      hasAddOns,
    // Whether a bundle rule makes this product the anchor of a "Frequently bought together" set (P4-06): rules only, no
    // Shopify read, the same for every shopper. The card asks for the set itself after load (/api/product-bundle) and
    // renders nothing when no size has a complete set in stock. False = the card is not mounted and costs nothing.
    bundleExpected: hasBundle,
    canonical: siteOrigin ? `${siteOrigin}/products/${product.handle}` : null,
    siteOrigin,
    // Reviews: the section exists only with a provider; the aggregate (stars, rating markup) only when it has real reviews.
    reviewsEnabled: reviews.enabled,
    rating: reviews.aggregate,
    productJsonLd: buildProductJsonLd(product, siteOrigin, reviews.aggregate),
    breadcrumbJsonLd: buildBreadcrumbJsonLd(
      [
        {name: 'Home', path: '/'},
        {name: 'Collections', path: '/collections'},
        {name: product.title, path: `/products/${product.handle}`},
      ],
      siteOrigin,
    ),
  };
}

export default function Product() {
  const {
    product,
    protection,
    brandLink,
    addOnsExpected,
    bundleExpected,
    offerTags,
    reviewsEnabled,
    rating,
  } = useLoaderData<typeof loader>();
  const [searchParams] = useSearchParams();
  const {open} = useAside();

  // The same pure functions the server used, so the first render and later switches always agree.
  const variant = selectVariant(
    product.variants,
    parseSelectedOptions(searchParams, product.options),
  );
  if (!variant) return null;
  const variantImageIndex = variant.image
    ? product.media.findIndex(
        (item) =>
          item.kind === 'image' && item.image.url === variant.image?.url,
      )
    : -1;

  return (
    // pb-24 below 1024 px: room for the phone's sticky Add to cart bar, so it never covers the last lines of the page.
    <div className="py-4 pb-24 max-lg:[&_:is(a,button,input,select,summary,textarea,[tabindex])]:scroll-mb-28 lg:pb-4">
      <Breadcrumb
        items={[
          {label: 'Home', to: '/'},
          {label: 'Collections', to: '/collections'},
          {label: product.title},
        ]}
      />
      <div className="mt-4 grid gap-6 lg:grid-cols-2 lg:gap-10">
        {/* The gallery is the sticky column on desktop, not the buy box: the buy box holds the protection, delivery, pickup and
            add-on cards and can be taller than a laptop screen, and a sticky box taller than the screen would hide its lower
            controls until the end of the grid. */}
        <div className="min-w-0 lg:sticky lg:top-4 lg:self-start">
          <ProductGallery
            key={variant.image?.url ?? 'default'}
            media={product.media}
            title={product.title}
            initialIndex={Math.max(variantImageIndex, 0)}
          />
        </div>
        <ProductBuyBox
          key={product.id}
          product={product}
          variant={variant}
          protection={protection}
          brandLink={brandLink}
          addOns={addOnsExpected}
          rating={rating}
          offerTags={offerTags}
        />
      </div>
      {bundleExpected ? (
        // `empty:hidden`: when the card has nothing to show (no complete set for this size) the wrapper is empty and its
        // margin goes with it.
        <div className="mt-8 empty:hidden">
          <FrequentlyBoughtTogether
            productId={product.id}
            anchor={{
              variantId: variant.id,
              productTitle: product.title,
              size: sizeOf(variant.selectedOptions),
              available: variant.available,
              price: variant.price,
            }}
            onViewCart={() => open('cart')}
          />
        </div>
      ) : null}
      <ProductSections
        product={product}
        brandLink={brandLink}
        reviews={reviewsEnabled}
      />
      {/* Where the phone's sticky bar steps aside (useStickyAddBar), so it never covers the footer. */}
      <div id={PRODUCT_END_ID} className="h-px" />
      <Analytics.ProductView
        data={{
          products: [
            {
              id: product.id,
              title: product.title,
              price: variant.price.amount,
              vendor: product.vendor,
              variantId: variant.id,
              variantTitle: variant.title,
              quantity: 1,
            },
          ],
        }}
      />
    </div>
  );
}
