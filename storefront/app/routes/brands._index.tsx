import {MATTRESS_FIRST_SORT} from '~/lib/filters';
import {withLeadSort} from '~/lib/shopify/brand-path';
import {Image} from '~/lib/hydrogen/image';
import {Link, useLoaderData} from 'react-router';
import type {Route} from './+types/brands._index';
import {Breadcrumb} from '~/components/ui/Breadcrumb';
import {cardStyles} from '~/components/ui/Card';
import {cn} from '~/components/ui/cn';
import {previewRobotsMeta} from '~/lib/pages/head';
import {canonicalUrl} from '~/lib/seo/canonical';
import {pageHeadTags, seoTemplates} from '~/lib/seo/page-head';
import {resolveSiteOrigin} from '~/lib/site-origin';
import {loadBrandsIndex} from '~/lib/shopify/brand-data';

// Brand index (REQ-COL-005, P3B-06): every `brand` metaobject, linking to its page.

const BRANDS_TITLE = seoTemplates.collectionTitle('Mattress Brands');

export const meta: Route.MetaFunction = ({data}) => [
  ...previewRobotsMeta(data?.source),
  {title: BRANDS_TITLE},
  ...pageHeadTags({
    title: BRANDS_TITLE,
    description:
      'Shop Serta, Sealy, Tempur-Pedic, Beautyrest, Stearns & Foster, Casper and more mattress brands at Mattress Fitness in Cypress, TX. Compare feels and sizes.',
    canonical: data?.canonical ?? null,
    origin: data?.siteOrigin ?? null,
  }),
];

export async function loader({context, request}: Route.LoaderArgs) {
  // Never the request's Host (P-L2).
  const siteOrigin = resolveSiteOrigin({
    env: context.env,
    requestUrl: request.url,
    isDev: import.meta.env.DEV,
  });
  // Sample brands are a development aid; production never shows them.
  const index = await loadBrandsIndex(context.storefront, {
    allowFixtures: !import.meta.env.PROD,
  });
  return {...index, siteOrigin, canonical: canonicalUrl(siteOrigin, '/brands')};
}

export default function BrandsIndex() {
  const {brands} = useLoaderData<typeof loader>();

  return (
    <div className="py-4">
      <Breadcrumb items={[{label: 'Home', to: '/'}, {label: 'Brands'}]} />
      <h1 className="mt-2 type-display text-4xl md:text-5xl">Brands</h1>

      {brands.length === 0 ? (
        <p className="mt-6 text-base text-fg-muted">
          Brands are not available right now. Please try again in a moment.
        </p>
      ) : (
        // A brand is shown by its name as text; a logo appears only when its entry in admin has one (permission pending, D4).
        <ul
          aria-label="Brands"
          className="mt-6 grid grid-cols-2 gap-3 md:mt-8 md:grid-cols-4 md:gap-4 lg:grid-cols-6"
        >
          {brands.map((brand) => (
            <li key={brand.handle}>
              <Link
                to={withLeadSort(brand.to, MATTRESS_FIRST_SORT)}
                prefetch="intent"
                className={cn(
                  cardStyles({interactive: true, padding: 'none'}),
                  'flex h-full min-h-19 flex-col items-center justify-center gap-2 p-4 text-center text-base font-extrabold break-words md:min-h-33 md:text-lg',
                )}
              >
                {brand.logo ? (
                  // The logo replaces the name; its alt keeps the link named for screen readers.
                  <Image
                    data={brand.logo}
                    alt={brand.name}
                    sizes="160px"
                    className="h-auto max-h-16 w-auto max-w-full object-contain"
                  />
                ) : (
                  brand.name
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
