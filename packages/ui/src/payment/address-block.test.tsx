// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { AddressBlock, AddressPlaceholder } from '@zkpay/ui/payment/address-block';
import { stubClipboard } from '../../test/clipboard.ts';
import { renderInEnglish } from '../../test/render.tsx';

const ADDRESS = '0x9F3a6c1e5B7D2048aAc41b2E6f0D9b83C75e1A24';

const readGroups = (): (string | null)[] =>
  [...document.querySelectorAll('[data-slot="address-groups"] > span')].map((group) => group.textContent);

describe('AddressBlock', () => {
  afterEach(cleanup);

  it('splits the address into groups of four and marks one of them', () => {
    renderInEnglish(<AddressBlock address={ADDRESS} network="Base" caseSensitive={false} />);

    expect(readGroups()).toEqual(['0x9F', '3a6c', '1e5B', '7D20', '48aA', 'c41b', '2E6f', '0D9b', '83C7', '5e1A', '24']);
    expect([...document.querySelectorAll('[data-marked]')].map((group) => group.textContent)).toEqual(['48aA']);
  });

  it('spells the address to a screen reader, with the marked group and the case where it matters', () => {
    renderInEnglish(<AddressBlock address="7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU" network="Solana" caseSensitive />);

    const spoken = screen.getByText(/^Solana payment address: /).textContent;
    expect(spoken).toContain('address: 7 lower x capital K capital X, lower t lower g 2 capital C,');
    expect(spoken).toContain('marked group: 3 capital T capital Z capital R');
  });

  it('keeps a name that a person can read in one piece', () => {
    renderInEnglish(<AddressBlock address="shop.near" network="NEAR" caseSensitive={false} />);

    expect(readGroups()).toEqual(['shop.near']);
    expect(document.querySelector('[data-marked]')).toBeNull();
  });

  it('says what to check in the wallet once the address is copied', async () => {
    stubClipboard({ writeText: () => Promise.resolve() });
    renderInEnglish(<AddressBlock address={ADDRESS} network="Base" caseSensitive={false} />);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy Base address' }));
      await Promise.resolve();
    });

    expect(screen.getByRole('status').textContent).toBe(
      'Copied. When your wallet shows the confirm screen, check that 48aA appears in the middle of the address.',
    );
  });

  it('offers no copy of an address that nobody should pay to', () => {
    renderInEnglish(
      <AddressBlock address={ADDRESS} network="Base" caseSensitive={false} label="Recipient address" copyable={false} />,
    );

    expect(screen.queryByText('Recipient address')).not.toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    expect(document.body.textContent).not.toContain('confirm screen');
  });
});

describe('AddressPlaceholder', () => {
  afterEach(cleanup);

  it('says that the address is being checked and offers nothing to copy', () => {
    renderInEnglish(<AddressPlaceholder network="Base" characters={42} />);

    expect(screen.queryByText('Checking the payment address')).not.toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
