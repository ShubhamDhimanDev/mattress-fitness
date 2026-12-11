import {Link} from 'react-router';
import {cn} from '~/components/ui/cn';
import {brandOffersPath} from '~/lib/shopify/brand-path';
import {PRIMARY_COLLECTION_HANDLE} from '~/lib/shopify/config';
import {SITE_IMAGES} from '~/lib/site-images';

// The holiday sale hero at the top of the home page (owner request 2026-12-11). Two pieces of the owner's artwork: a tall
// one for phones and a wide one from `md` up. The words are part of the pictures, so the alt text carries them. Fixed in
// code: no Shopify content drives it. The brand marks fall under the same open permission as the brand logos
// (docs/design/BRAND_TOKENS.md).

const ALT =
  'Holiday sale: save up to 70% off. Our technology ensures you find your perfect fit. ' +
  'Get pressure mapped in-store today, for free. ' +
  'Shop from brands: Aireloom, Tempur-Pedic, Beautyrest, Casper, Serta, Puffy, Helix and more.';

// Each link lies over its logo in the artwork. The positions are percentages of the picture, so they follow it at any
// width; they must be measured again if the artwork changes. Base classes are the phone picture, `md:` the wide one.
const BRAND_AREAS = [
  {
    name: 'Aireloom',
    to: brandOffersPath('aireloom'),
    area: 'top-[81.5%] left-[4%] h-[8.5%] w-[32.4%] md:top-[83.5%] md:left-[1.6%] md:h-[15%] md:w-[16.1%]',
  },
  {
    name: 'Tempur-Pedic',
    to: brandOffersPath('tempur-pedic'),
    area: 'top-[81.5%] left-[36.4%] h-[8.5%] w-[28.3%] md:top-[83.5%] md:left-[17.7%] md:h-[15%] md:w-[14.9%]',
  },
  {
    name: 'Beautyrest',
    to: brandOffersPath('beautyrest'),
    area: 'top-[81.5%] left-[64.7%] h-[8.5%] w-[31.3%] md:top-[83.5%] md:left-[32.6%] md:h-[15%] md:w-[16.3%]',
  },
  {
    name: 'Casper',
    to: brandOffersPath('casper'),
    area: 'top-[90%] left-[4%] h-[8.6%] w-[20.9%] md:top-[83.5%] md:left-[48.9%] md:h-[15%] md:w-[11.7%]',
  },
  {
    name: 'Serta',
    to: brandOffersPath('serta'),
    area: 'top-[90%] left-[24.9%] h-[8.6%] w-[17%] md:top-[83.5%] md:left-[60.6%] md:h-[15%] md:w-[8.2%]',
  },
  {
    name: 'Puffy',
    to: brandOffersPath('puffy'),
    area: 'top-[90%] left-[41.9%] h-[8.6%] w-[19.6%] md:top-[83.5%] md:left-[68.8%] md:h-[15%] md:w-[11.4%]',
  },
  {
    name: 'Helix',
    to: brandOffersPath('helix'),
    area: 'top-[90%] left-[61.5%] h-[8.6%] w-[19.5%] md:top-[83.5%] md:left-[80.2%] md:h-[15%] md:w-[10.8%]',
  },
  {
    name: 'all brands',
    to: '/brands',
    area: 'top-[90%] left-[81%] h-[8.6%] w-[15%] md:top-[83.5%] md:left-[91%] md:h-[15%] md:w-[8.4%]',
  },
] as const;

// React 18 does not know the camelCase `fetchPriority` prop; the lowercase DOM attribute works (see BrandLogo).
const HIGH_PRIORITY = {fetchpriority: 'high'};

export function HolidayHero() {
  const {holidaySaleTall: tall, holidaySaleWide: wide} = SITE_IMAGES;

  return (
    <section aria-label="Holiday sale">
      <div className="relative overflow-hidden rounded-hero">
        <picture>
          <source
            media="(min-width: 768px)"
            srcSet={wide.srcSet}
            sizes="(min-width: 1280px) 1280px, 100vw"
            width={wide.width}
            height={wide.height}
          />
          <img
            src={tall.src}
            srcSet={tall.srcSet}
            sizes="100vw"
            width={tall.width}
            height={tall.height}
            alt={ALT}
            loading="eager"
            {...HIGH_PRIORITY}
            decoding="async"
            className="aspect-[1086/1306] h-auto w-full md:aspect-[1600/707]"
          />
        </picture>

        {/* Everything above the brand row shops the sale. */}
        <Link
          to={`/collections/${PRIMARY_COLLECTION_HANDLE}`}
          prefetch="intent"
          className="absolute inset-x-0 top-0 h-[75%] focus-visible:-outline-offset-4"
        >
          <span className="sr-only">Shop the holiday sale</span>
        </Link>

        <ul aria-label="Brands in the sale">
          {BRAND_AREAS.map((brand) => (
            <li key={brand.to}>
              <Link
                to={brand.to}
                prefetch="intent"
                className={cn(
                  'absolute rounded-choice focus-visible:-outline-offset-2',
                  brand.area,
                )}
              >
                <span className="sr-only">Shop {brand.name}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
