// @vitest-environment jsdom
import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {cleanup, render, screen, within} from '@testing-library/react';
import {MemoryRouter} from 'react-router';
import {afterEach, describe, expect, it} from 'vitest';
import {SaleOffers} from '~/components/home/SaleOffers';
import {SITE_IMAGES} from '~/lib/site-images';

// CR-35: the brand offers under the home hero. The wording is the owner's (taken from the supplied sale images); the test
// pins that it is live text with working brand links, and that every photograph it uses exists in public/images.

afterEach(cleanup);

function renderOffers() {
  render(
    <MemoryRouter>
      <SaleOffers />
    </MemoryRouter>,
  );
}

describe('SaleOffers: the offer text is markup, not part of a picture', () => {
  it('has one labelled section with the King-for-Queen banner as text', () => {
    renderOffers();
    expect(
      screen.getByRole('region', {name: 'Brand offers'}),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', {
        level: 3,
        name: 'Buy King Mattress at the price of Queen',
      }),
    ).toBeInTheDocument();
    // The banner has no subtitle (DEC-175): nothing between the heading and its buttons.
    expect(screen.queryByText(/Get King at the price of Queen/)).toBeNull();
    // The free adjustable base ended with this promotion.
    expect(screen.queryByText(/free adjustable base/i)).toBeNull();
    // California King is no longer advertised (owner request 2026-12-16, DEC-173).
    expect(
      screen.getByRole('region', {name: 'Brand offers'}).textContent,
    ).not.toMatch(/California King|Cal King/i);
    expect(screen.getByText('*T&C apply.')).toBeInTheDocument();
  });

  it('no longer shows the percentage tiles or the adjustable-set cards (DEC-158)', () => {
    renderOffers();
    const text =
      screen.getByRole('region', {name: 'Brand offers'}).textContent ?? '';
    expect(text).not.toMatch(/70%|60%/);
    expect(text).not.toMatch(/adjustable sets|free gift/i);
  });

  it('puts a live "--% off" stamp on the Casper and Helix banners, and no dollar amount', () => {
    renderOffers();
    expect(
      screen.getByRole('heading', {level: 3, name: 'Casper'}),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Mattresses, pillows and sheets.'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', {level: 3, name: 'Helix'}),
    ).toBeInTheDocument();
    const text =
      screen.getByRole('region', {name: 'Brand offers'}).textContent ?? '';
    // The stamps are text: the owner's figures (Casper up to 20%, DEC-162; Helix a flat 20%, DEC-165).
    expect(screen.getAllByText('20%')).toHaveLength(2);
    expect(text).not.toMatch(/\$\d/);
  });

  it('keeps the moving ticker out of the accessibility tree, as it repeats the offers written out below', () => {
    renderOffers();
    const ticker = screen
      .getByRole('region', {name: 'Brand offers'})
      .querySelector('[aria-hidden="true"].overflow-hidden');
    expect(ticker?.textContent).toMatch(/Casper: up to 20% off/);
    expect(ticker?.textContent).toMatch(/Helix: flat 20% off/);
  });

  it('sends the King-for-Queen banner to Aireloom and Molecule, and to no other brand', () => {
    renderOffers();
    const banner = screen
      .getByRole('heading', {
        level: 3,
        name: 'Buy King Mattress at the price of Queen',
      })
      .closest('div')?.parentElement;
    const hrefs = within(banner as HTMLElement)
      .getAllByRole('link')
      .map((link) => link.getAttribute('href'));
    expect(hrefs).toEqual(['/brands/aireloom', '/brands/molecule']);
  });

  it('does not offer a brand the store does not carry', () => {
    renderOffers();
    expect(screen.queryByText(/purple/i)).toBeNull();
  });
});

describe('SaleOffers: links and pictures', () => {
  it('sends every action to a brand page of a brand the store carries', () => {
    renderOffers();
    const section = screen.getByRole('region', {name: 'Brand offers'});
    const hrefs = within(section)
      .getAllByRole('link')
      .map((link) => link.getAttribute('href'));
    expect(hrefs.length).toBeGreaterThanOrEqual(4);
    const allowed = ['aireloom', 'molecule', 'casper', 'helix'].map(
      (handle) => `/brands/${handle}`,
    );
    for (const href of hrefs) expect(allowed).toContain(href);
  });

  it('gives every link a name that says where it goes', () => {
    renderOffers();
    for (const link of within(
      screen.getByRole('region', {name: 'Brand offers'}),
    ).getAllByRole('link')) {
      expect(link).toHaveAccessibleName(/shop/i);
    }
  });

  it('uses only photographs that ship in public/images, each in both widths', () => {
    const offerImages = Object.entries(SITE_IMAGES).filter(([name]) =>
      name.startsWith('offer'),
    );
    expect(offerImages).toHaveLength(7);
    for (const [, image] of offerImages) {
      if (!('src' in image)) continue;
      const files = [
        image.src,
        ...image.srcSet.split(',').map((part) => part.trim().split(' ')[0]),
      ];
      for (const file of files) {
        expect(existsSync(resolve('public', `.${file}`)), file).toBe(true);
      }
    }
  });

  it('describes the pictures that carry meaning and leaves decorative ones empty', () => {
    renderOffers();
    expect(
      screen.getByRole('img', {name: /plain white pillow-top mattress/}),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('img').length).toBeGreaterThanOrEqual(3);
  });
});
