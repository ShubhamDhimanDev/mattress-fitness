import {lazy, Suspense, type ComponentType} from 'react';
import {useLoaderData, useRouteLoaderData} from 'react-router';
import type {Route} from './+types/_index';
import {HomeSections} from '~/components/home/HomeSections';
import type {SignupPublicConfig} from '~/lib/signup/shared';
import {formatPageTitle} from '~/components/layout/documentTitle';
import type {RootLoader} from '~/root';
import {loadHome} from '~/lib/shopify/home-data';
import {canonicalUrl} from '~/lib/seo/canonical';
import {HOME_DESCRIPTION, pageHeadTags} from '~/lib/seo/page-head';
import {buildHomeJsonLd} from '~/lib/seo/organization';
import {resolveSiteOrigin} from '~/lib/site-origin';

// The newsletter pop-up (CR-34) loads only on the home page and only when the signup is on; a chunk that cannot be
// downloaded hides it and nothing else (NFR-013).
const NoModal: ComponentType<{config: SignupPublicConfig}> = () => null;
const NewsletterModal = lazy(
  (): Promise<{default: ComponentType<{config: SignupPublicConfig}>}> =>
    import('~/components/signup/NewsletterModal').then(
      (module) => ({default: module.NewsletterModal}),
      () => ({default: NoModal}),
    ),
);

export const meta: Route.MetaFunction = ({data}) => [
  {title: formatPageTitle()},
  ...pageHeadTags({
    title: formatPageTitle(),
    description: HOME_DESCRIPTION,
    canonical: data?.canonical ?? null,
    origin: data?.siteOrigin ?? null,
  }),
  // Organization, WebSite and FurnitureStore (schema brief 2026-12-01); none without a site origin.
  ...(data?.businessJsonLd ? [{'script:ld+json': data.businessJsonLd}] : []),
];

export async function loader({context, request}: Route.LoaderArgs) {
  // Never the request's Host (P-L2): without a configured origin there is no canonical and no absolute share image.
  const siteOrigin = resolveSiteOrigin({
    env: context.env,
    requestUrl: request.url,
    isDev: import.meta.env.DEV,
  });
  return {
    ...(await loadHome(context.storefront)),
    siteOrigin,
    canonical: canonicalUrl(siteOrigin, '/'),
    businessJsonLd: buildHomeJsonLd(siteOrigin),
  };
}

/**
 * Home (REQ-HOME-001). The blocks and their order come from the `homepage_section` entries in Shopify admin
 * (P3B-13); catalog blocks fill themselves from catalog data and are left out when it is missing, so a new
 * or half-configured store still gets a working page.
 */
export default function Homepage() {
  const home = useLoaderData<typeof loader>();
  // The signup block's configuration comes from the root loader (one place decides whether Klaviyo is set up, P7-02).
  const root = useRouteLoaderData<RootLoader>('root');
  const signup = root?.signup ?? null;
  return (
    <>
      <HomeSections home={home} signup={signup} />
      {signup ? (
        <Suspense fallback={null}>
          <NewsletterModal config={signup} />
        </Suspense>
      ) : null}
    </>
  );
}
