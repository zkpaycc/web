// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { createUiStrings } from '@zkpay/i18n';
import { UiProvider } from '@zkpay/ui';
import { afterEach, expect, it } from 'vitest';
import type { TxLookupResult } from '../tx-lookup.ts';
import { TxLookupReport } from './TxLookupReport.tsx';

function report(status: TxLookupResult['status']): HTMLElement {
  const result = { status, headline: 'Headline', explanation: 'Explanation.', txHash: '0x' };
  const lookup = { isLooking: false, result, lookUp: () => Promise.resolve(undefined), clear: () => undefined };
  render(
    <UiProvider strings={createUiStrings('en')}>
      <TxLookupReport lookup={lookup} />
    </UiProvider>,
  );
  return screen.getByTestId('tx-lookup-result');
}

afterEach(cleanup);

it.each([
  ['matched', 'success'],
  ['pending', 'info'],
  ['failed', 'danger'],
  ['not_seen', 'warning'],
  ['wrong_asset', 'warning'],
] as const)('gives a transaction that is "%s" the look of %s', (status, tone) => {
  expect(report(status).querySelector('.zk-banner')?.className).toBe(`zk-banner zk-banner--${tone}`);
});
