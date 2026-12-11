import {AdminLinkAction} from '~/components/home/AdminLinkAction';
import {HighlightedText} from '~/components/home/HighlightedText';
import {HomeFinder} from '~/components/home/HomeFinder';
import {buttonStyles} from '~/components/ui/Button';
import {cn} from '~/components/ui/cn';
import {displayHeadingClass} from '~/lib/display-type';
import type {AdminLink} from '~/lib/shopify/admin-link';
import {plainHeading} from '~/lib/shopify/home-highlight';
import type {HomeFinderData} from '~/lib/shopify/home-finder';
import {keyedText} from '~/lib/shopify/keys';

type HeroSectionProps = {
  id: string;
  heading: string | null;
  body: readonly string[];
  link: AdminLink | null;
  linkLabel: string | null;
  finder: HomeFinderData | null;
  /** The page's single h1: the first hero with a heading. */
  asPageTitle: boolean;
};

/**
 * The admin hero block (REQ-HOME-001, CR-31): the heading with its `[[highlighted phrase]]`, the text, the optional button
 * from admin and the finder card. Text and link come from the `homepage_section` entry; the finder from the catalog. It has
 * no picture: the holiday sale artwork above it (HolidayHero) is the page's hero image (owner request 2026-12-11).
 */
export function HeroSection({
  id,
  heading,
  body,
  link,
  linkLabel,
  finder,
  asPageTitle,
}: HeroSectionProps) {
  const headingId = `${id}-heading`;
  const Heading = asPageTitle ? 'h1' : 'h2';
  const headingLink = link !== null && linkLabel === null;

  return (
    <section
      aria-labelledby={heading ? headingId : undefined}
      className="rounded-hero bg-paper px-4 py-8 md:px-10 md:py-14"
    >
      <div className="mx-auto flex max-w-3xl min-w-0 flex-col items-center gap-5 text-center">
        {heading ? (
          <Heading
            id={headingId}
            className={cn(
              displayHeadingClass(plainHeading(heading)),
              'text-hero text-balance md:text-display',
            )}
          >
            {link && headingLink ? (
              <AdminLinkAction link={link}>
                <HighlightedText text={heading} />
              </AdminLinkAction>
            ) : (
              <HighlightedText text={heading} />
            )}
          </Heading>
        ) : null}
        {keyedText(body).map((paragraph) => (
          <p
            key={paragraph.key}
            className="max-w-prose text-lead text-fg-muted"
          >
            {paragraph.text}
          </p>
        ))}
        {link && linkLabel ? (
          <AdminLinkAction link={link} className={buttonStyles({size: 'lg'})}>
            {linkLabel}
          </AdminLinkAction>
        ) : null}
        {finder ? (
          <div className="mt-2 w-full max-w-2xl text-left">
            <HomeFinder finder={finder} />
          </div>
        ) : null}
      </div>
    </section>
  );
}
