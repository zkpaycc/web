// @vitest-environment jsdom
import { cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { renderScreen } from '../../test/render.tsx';
import type { TxLookupResult } from '../tx-lookup.ts';
import type { TxLookup } from '../use-tx-lookup.ts';
import { TxLookupReport } from './TxLookupReport.tsx';

const HASH = `0x${'ab'.repeat(32)}`;

function show(changes: Partial<TxLookupResult> = {}, isLooking = false): void {
  const result: TxLookupResult = {
    status: 'failed',
    headline: () => 'Failed on Base',
    explanation: [() => 'It moved no money.', () => 'Check again.'],
    txHash: HASH,
    ...changes,
  };
  const lookup: TxLookup = {
    isLooking,
    result: isLooking ? null : result,
    lookUp: () => Promise.resolve(undefined),
    clear: () => undefined,
  };
  renderScreen(<TxLookupReport lookup={lookup} />, {});
}

afterEach(cleanup);

describe('the report on a transaction', () => {
  it.each([
    ['matched', 'success'],
    ['pending', 'info'],
    ['failed', 'destructive'],
    ['not_seen', 'warning'],
    ['wrong_asset', 'warning'],
  ] as const)('gives one that is "%s" the look of %s', (status, variant) => {
    show({ status });

    expect(screen.getByTestId('tx-lookup-result').dataset['variant']).toBe(variant);
  });

  it('says what it shows to a screen reader as well', async () => {
    show();

    expect(await screen.findByText('Failed on Base. It moved no money. Check again.')).toBeDefined();
  });

  it('says what it is doing until there is an answer', async () => {
    show({}, true);

    const looking = 'Looking for this transaction on public networks...';
    expect(screen.getByText(looking)).toBeDefined();
    await waitFor(() => {
      expect(screen.getAllByRole('status').at(-1)?.textContent).toBe(looking);
    });
  });

  it('shows the payment address to somebody who has to compare it', () => {
    show({ paymentAddress: '0x9f3a', explorerTxUrl: `https://basescan.org/tx/${HASH}` });

    expect(screen.getByText('0x9f3a')).toBeDefined();
    expect(screen.getByRole('link', { name: /Open in the block explorer/ })).toBeDefined();
  });

  it('names no address when there is nothing to compare', () => {
    show();

    expect(screen.getByTestId('tx-lookup-result').textContent).not.toContain('Payment address');
  });

  it.each([
    ['paid', 'Payment ref 7W301-Z651K, Status at zkpay: Paid'],
    ['future_status', 'Payment ref 7W301-Z651K, Status at zkpay: future_status'],
  ])('shows what zkpay says of a payment that is "%s"', (status, line) => {
    show({ apiEnrichment: { paymentRef: '7W301-Z651K', status } });

    expect(screen.getByText(/^Payment ref/).textContent).toBe(line);
  });
});
