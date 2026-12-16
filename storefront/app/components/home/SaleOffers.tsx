import {Button} from '~/components/ui/Button';
import {cn} from '~/components/ui/cn';
import {SiteImage} from '~/components/ui/SiteImage';
import {brandOffersPath} from '~/lib/shopify/brand-path';
import {SITE_IMAGES, type SiteImage as SiteImageData} from '~/lib/site-images';

// The brand offers under the home hero (owner request 2026-11-05, CR-35; creative and motion reworked 2026-11-06). Like the
// Black Friday banner above the hero, this is the client's own campaign and is fixed in code, not driven by Shopify content.
// Every word is live markup, so it can be read, selected and translated; only the photographs are pictures. They are the
// owner's supplied images (.sale-images/), cropped to the photograph alone because the originals had their headlines drawn in.
//
// The wording is the owner's, taken from those images. It is NOT checked against Shopify: a "free gift" or a "free base" is
// a promise that needs its own discount in Shopify admin (gift and bundle prices come only from Shopify discounts, ADR-0003),
// and every amount here must be true on this store before the page goes live. Each link goes to the brand's own page.
//
// Motion is CSS only and every piece is decoration (aria-hidden): the float, pulse ring and ticker run under
// `motion-safe:`, and the scroll reveal under a no-preference media query (tailwind.css), so reduced-motion visitors get a
// still page with the same content.

// The owner's figures: Casper up to 20% (2026-12-11), Helix a flat 20% (2026-12-14). Like every amount here they are not
// checked against Shopify; each must exist as a real discount in Shopify admin before the page goes live.
const CASPER_PERCENT = 20;
const HELIX_PERCENT = 20;

type BrandLink = {readonly brand: string; readonly handle: string};

type Banner = {
  /** One button per brand: a banner may cover several brands, each going to its own page. */
  readonly links: readonly BrandLink[];
  readonly heading: string;
  /** A line under the heading; left out when the heading says it all. */
  readonly text?: string;
  readonly image: SiteImageData;
  readonly alt: string;
  /**
   * Where the words sit on a full-width banner. `left`: white text over a dark fade from the left edge. `right`: dark text
   * over the light wall of the photograph, with a soft light fade behind it. Half-width banners always put the words at
   * the bottom.
   */
  readonly side: 'left' | 'right';
  /** The words take the left half on a wide screen, and sit under the photograph (not over it) below that. */
  readonly narrow?: boolean;
  /** A "--% off" stamp on the photograph, when the banner carries a percentage offer. */
  readonly percent?: number;
  /** The percentage is the same on everything, so it is not worded "up to". */
  readonly flat?: boolean;
};

// The client's promotion until 2027-01-10 (it replaces the free adjustable base, 2026-12-16). The prices are set in
// Shopify by scripts/catalog/promo-2026-12/apply.mjs: remove this banner and its ticker line when they are restored.
const WIDE_BANNER: Banner = {
  links: [
    {brand: 'Aireloom', handle: 'aireloom'},
    {brand: 'Molecule', handle: 'molecule'},
  ],
  heading: 'Buy King Mattress at the price of Queen',
  // No subtitle: the owner removed it (2026-12-16, DEC-175); the heading and the two brand buttons carry the offer.
  image: SITE_IMAGES.offerKing,
  alt: 'A plain white pillow-top mattress on an upholstered bed in a warm bedroom',
  side: 'left',
  // Keeps the long heading in the left half, so the mattress stays in view.
  narrow: true,
};

const HALF_BANNERS: readonly Banner[] = [
  {
    links: [{brand: 'Casper', handle: 'casper'}],
    heading: 'Casper',
    text: 'Mattresses, pillows and sheets.',
    image: SITE_IMAGES.offerCasper,
    alt: 'Two friends laughing on a mattress in a bright bedroom',
    side: 'right',
    percent: CASPER_PERCENT,
  },
  {
    links: [{brand: 'Helix', handle: 'helix'}],
    heading: 'Helix',
    text: 'Hybrid mattresses in plush, medium and firm feels.',
    image: SITE_IMAGES.offerHelix,
    alt: 'A hybrid mattress on a wooden bed frame in a calm bedroom',
    side: 'left',
    percent: HELIX_PERCENT,
    flat: true,
  },
];

const HEADING_ID = 'brand-offers-heading';
const GOLD =
  'bg-[linear-gradient(135deg,var(--color-accent-200),var(--color-accent-300)_50%,var(--color-accent-400))]';

/** The ticker above the offers: every discount in one moving line. Decoration; the same offers are written out below. */
function DealTicker() {
  const deals = [
    ...HALF_BANNERS.flatMap((banner) =>
      banner.percent && banner.links[0]
        ? [
            `${banner.links[0].brand}: ${banner.flat ? 'flat' : 'up to'} ${banner.percent}% off`,
          ]
        : [],
    ),
    'Buy King Mattress at the price of Queen on Aireloom and Molecule',
  ];
  const line = (
    <>
      {deals.map((deal) => (
        <span
          key={deal}
          className="flex shrink-0 items-center gap-6 text-sm font-extrabold tracking-wide uppercase"
        >
          {deal}
          <span className="size-1.5 rotate-45 bg-accent-300" />
        </span>
      ))}
    </>
  );
  return (
    <div
      aria-hidden="true"
      className="on-dark overflow-hidden rounded-pill bg-ink-900 py-3 text-white"
    >
      <div className="flex w-max gap-6 motion-safe:animate-marquee">
        <div className="flex gap-6">{line}</div>
        <div className="hidden gap-6 motion-safe:flex">{line}</div>
      </div>
    </div>
  );
}

/** The round "--% off" stamp pinned to a banner photograph. */
function PercentStamp({percent, flat}: {percent: number; flat?: boolean}) {
  return (
    <p
      className={cn(
        'absolute top-3 right-3 flex size-24 flex-col items-center justify-center rounded-full text-center text-ink-900 [--float-tilt:8deg] motion-safe:animate-float md:top-4 md:right-4 md:size-28',
        GOLD,
      )}
    >
      <span
        aria-hidden="true"
        className="absolute inset-0 rounded-full motion-safe:animate-pulse-ring"
      />
      <span className="text-xs leading-none font-extrabold uppercase">
        {flat ? 'Flat' : 'Up to'}
      </span>
      <span className="type-display text-4xl leading-none md:text-5xl">
        {percent}%
      </span>
      <span className="text-sm leading-none font-extrabold uppercase">Off</span>
    </p>
  );
}

function PhotoBanner({banner, half}: {banner: Banner; half?: boolean}) {
  const left = banner.side === 'left';
  return (
    <div
      className={cn(
        // A flex column with the words in the flow: the box keeps the photograph's ratio as its MINIMUM height and grows with the
        // words, so a banner with several buttons (the wide one) is never cut off at the top on a phone.
        'reveal group relative flex flex-col justify-end overflow-hidden rounded-panel',
        // A minimum height, not an aspect ratio, on a phone: the box is clipped (overflow-hidden), and a clipped box does not
        // grow to fit its words, so the wide banner's buttons pushed its heading out of sight.
        half
          ? 'min-h-64 md:min-h-96'
          : banner.narrow
            ? 'lg:aspect-[21/9] lg:justify-center'
            : 'min-h-64 md:aspect-[21/9] md:min-h-0 md:justify-center',
        left ? 'on-dark text-white' : 'text-ink-900',
        banner.narrow && 'bg-ink-900',
      )}
    >
      <SiteImage
        image={banner.image}
        aspectRatio={half ? '4 / 3' : banner.narrow ? '16 / 9' : '21 / 9'}
        alt={banner.alt}
        sizes={half ? '(min-width: 768px) 50vw, 100vw' : '100vw'}
        className={cn(
          'w-full object-cover motion-safe:transition-transform motion-safe:duration-1000 motion-safe:group-hover:scale-105',
          banner.narrow
            ? 'object-right lg:absolute lg:inset-0 lg:h-full'
            : 'absolute inset-0 h-full',
        )}
      />
      {/* The fade sits behind the words only, so the rest of the photograph stays at full brightness. */}
      <div
        aria-hidden="true"
        className={cn(
          'absolute inset-0',
          banner.narrow && 'hidden lg:block',
          left
            ? half
              ? 'bg-gradient-to-t from-ink-900/80 via-ink-900/20 to-transparent'
              : // The wide banner's words fill the whole box on a phone, so the dark fade covers all of it.
                'bg-gradient-to-t from-ink-900/85 via-ink-900/55 to-ink-900/30'
            : 'bg-gradient-to-t from-paper/90 via-paper/30 to-transparent',
          !half &&
            (left
              ? 'md:bg-gradient-to-r md:from-ink-900/80 md:via-ink-900/40 md:to-transparent'
              : 'md:bg-gradient-to-l md:from-paper/90 md:via-paper/40 md:to-transparent'),
        )}
      />
      {banner.percent ? (
        <PercentStamp percent={banner.percent} flat={banner.flat} />
      ) : null}
      <div
        className={cn(
          'relative flex flex-col gap-2 p-6',
          half
            ? 'items-start md:gap-3 md:p-8'
            : cn(
                'md:gap-3 md:p-12',
                left ? 'items-start' : 'items-start md:items-end md:text-right',
              ),
          banner.narrow && 'lg:max-w-[55%]',
        )}
      >
        <h3 className="type-display text-4xl md:text-5xl">{banner.heading}</h3>
        {banner.text ? (
          <p className="text-lg font-bold md:text-xl">{banner.text}</p>
        ) : null}
        <div className="flex flex-wrap gap-2 md:gap-3">
          {banner.links.map((link) => (
            <Button
              key={link.handle}
              to={brandOffersPath(link.handle)}
              prefetch="intent"
              // Several brands on one banner get the smaller button, so three of them fit in two rows on a phone.
              size={banner.links.length > 1 ? 'md' : 'lg'}
              variant={left ? 'primary' : 'dark'}
            >
              Shop {link.brand}
            </Button>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * Brand offers under the hero: a moving ticker of every deal, the King-for-Queen banner (Aireloom, Molecule) and a
 * Casper and a Helix banner side by side, each with a "--% off" stamp. All text is markup; none of it is read from Shopify.
 * The percentage tiles and the "adjustable sets" photo cards were removed at the owner's request (2026-12-10, DEC-158).
 */
export function SaleOffers() {
  return (
    <section
      aria-labelledby={HEADING_ID}
      className="flex flex-col gap-6 md:gap-8"
    >
      <h2 id={HEADING_ID} className="type-display text-3xl md:text-heading">
        Brand offers
      </h2>

      <DealTicker />

      <PhotoBanner banner={WIDE_BANNER} />

      <div className="grid gap-4 md:grid-cols-2 md:gap-6">
        {HALF_BANNERS.map((banner) => (
          <PhotoBanner key={banner.heading} banner={banner} half />
        ))}
      </div>

      <p className="text-caption text-fg-muted">*T&amp;C apply.</p>
    </section>
  );
}
