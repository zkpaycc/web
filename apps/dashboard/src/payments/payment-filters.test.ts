import { describe, expect, it } from 'vitest';
import { paymentWith } from '../../test/payments.ts';
import { filtersForApi, readFilters, readSearch } from './payment-filters.ts';

describe('filtersForApi', () => {
  it('leaves out what the API does not know', () => {
    const filters = readFilters(
      new URLSearchParams('status=lost&kind=other&created_from=yesterday&created_to='),
    );

    expect(filtersForApi(filters)).toMatchObject({
      status: undefined,
      kind: undefined,
      created_from: '',
      created_to: '',
    });
  });

  it('counts the last day in full, also over the end of a month', () => {
    const filters = readFilters(
      new URLSearchParams('created_from=2026-01-31&created_to=2026-01-31'),
    );

    expect(filtersForApi(filters)).toMatchObject({
      created_from: new Date(2026, 0, 31).toISOString(),
      created_to: new Date(2026, 1, 1).toISOString(),
    });
  });
});

describe('readSearch', () => {
  it('knows a whole id in any case', async () => {
    const { id } = await paymentWith();

    expect(readSearch(` ${id.toUpperCase()} `)).toEqual({ kind: 'payment', id });
  });

  it('brings a short reference into the form that is saved', async () => {
    const { ref } = await paymentWith();

    expect(readSearch(` ${ref.toLowerCase().replace('-', '')} `)).toEqual({ kind: 'text', q: ref });
  });

  it.each(['', '   '])('takes "%s" as no search', (typed) => {
    expect(readSearch(typed)).toEqual({ kind: 'text', q: '' });
  });

  it('searches for any other text as it was typed', () => {
    expect(readSearch(' order-7 ')).toEqual({ kind: 'text', q: 'order-7' });
  });
});
