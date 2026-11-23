import {Link} from 'react-router';
import {BUSINESS_ADDRESS, BUSINESS_PHONE} from '~/lib/business';
import {SITE_NAME, SLEEP_QUIZ_LINK} from '~/lib/navigation';

// A short block of plain text near the bottom of the home page (technical SEO report, section 7B): it says who the store
// is, where it is and which brands it carries, which lifts the page's text-to-code ratio and gives search and answer
// engines a clear description of the business. Fixed copy from the report, like the other campaign blocks; the address
// and phone come from lib/business.ts so they never drift from the footer.

const HEADING_ID = 'about-store-heading';

export function AboutStore() {
  return (
    <section aria-labelledby={HEADING_ID} className="max-w-prose">
      <h2
        id={HEADING_ID}
        className="mb-3 type-display text-3xl md:text-heading"
      >
        About {SITE_NAME} in Cypress, TX
      </h2>
      <div className="flex flex-col gap-3 text-base text-fg-muted">
        <p>
          {SITE_NAME} is a mattress store at {BUSINESS_ADDRESS.lines[0]} in
          Cypress, Texas. We carry Serta, Sealy, Tempur-Pedic, Beautyrest,
          Stearns &amp; Foster, Casper, Helix, Puffy, Brooklyn Bedding,
          Molecule, Aireloom, Kingsdown and Skechers mattresses powered by
          Serta, along with adjustable bases, box springs, bedding and
          furniture.
        </p>
        <p>
          Not sure where to start? Browse by size, feel and type, or take our
          short{' '}
          <Link to={SLEEP_QUIZ_LINK.to} className="underline">
            sleep quiz
          </Link>
          . As a general rule, side sleepers often prefer a softer feel, while
          back and stomach sleepers usually do better with a firmer one. You can
          also request a visit and we will have the right beds ready to try, or
          call{' '}
          <a href={BUSINESS_PHONE.href} className="underline">
            {BUSINESS_PHONE.display}
          </a>
          .
        </p>
      </div>
    </section>
  );
}
