import {describe, expect, it} from 'vitest';
import {formatPageTitle} from '~/components/layout/documentTitle';

// REQ-NAV-001 / NFR-003: every page has a distinct, descriptive title ending in the site name.
describe('formatPageTitle', () => {
  const cases: Array<[string | null | undefined, string]> = [
    ['Queen mattresses', 'Queen mattresses | Mattress Fitness'],
    ['  Sale  ', 'Sale | Mattress Fitness'],
    ['Mattress Fitness', 'Mattress Fitness'],
    [undefined, 'Mattress Fitness Cypress TX | Mattresses, Bases & Bedding'],
    [null, 'Mattress Fitness Cypress TX | Mattresses, Bases & Bedding'],
    ['', 'Mattress Fitness Cypress TX | Mattresses, Bases & Bedding'],
    ['   ', 'Mattress Fitness Cypress TX | Mattresses, Bases & Bedding'],
  ];

  it.each(cases)('%j gives %s', (input, expected) => {
    expect(formatPageTitle(input)).toBe(expected);
  });
});
