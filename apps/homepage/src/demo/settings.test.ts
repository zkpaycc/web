import { describe, expect, it } from 'vitest';
import { getSnapshot } from '@zkpay/registry';
import { parseAssetAmount } from '@zkpay/sdk';
import { COIN, ITEMS, findEndpoints, listDemoNetworks } from './settings.ts';

describe('findEndpoints', () => {
  const search = '?api=http://localhost:3000/&pay=http://localhost:5173&rt=ws://localhost:8787';

  it('points at a local backend on localhost', () => {
    expect(findEndpoints({ hostname: 'localhost', search })).toEqual({
      apiUrl: 'http://localhost:3000',
      payOrigin: 'http://localhost:5173',
      realtimeUrl: 'ws://localhost:8787',
    });
  });

  it('ignores the address of the page on the live site', () => {
    expect(findEndpoints({ hostname: 'zkpay.cc', search })).toEqual({
      apiUrl: 'https://api.zkpay.cc',
      payOrigin: 'https://pay.zkpay.cc',
      realtimeUrl: 'wss://rt.zkpay.cc',
    });
  });
});

describe('listDemoNetworks', () => {
  it('offers the open testnets that have USDC', () => {
    expect(listDemoNetworks().map(({ name }) => name).toSorted()).toEqual([
      'Base Sepolia',
      'Ethereum Sepolia',
      'Solana Devnet',
      'Sui Testnet',
    ]);
  });
});

describe('the prices of the demo shop', () => {
  const MINIMUMS = new Map(
    getSnapshot()
      .assets.filter(({ symbol }) => symbol === COIN)
      .map(({ network, sweepThreshold }) => [network, BigInt(sweepThreshold)]),
  );
  const FROM_THE_FAUCET = '20.00';

  it.each(listDemoNetworks())('are forwarded, and covered by the faucet, on $name', ({ caip2 }) => {
    const least = MINIMUMS.get(caip2) ?? 0n;
    expect(least).toBeGreaterThan(0n);
    const most = BigInt(parseAssetAmount(FROM_THE_FAUCET, caip2, COIN));

    for (const { price } of ITEMS) {
      const amount = BigInt(parseAssetAmount(price, caip2, COIN));
      expect(amount).toBeGreaterThanOrEqual(least);
      expect(amount).toBeLessThanOrEqual(most);
    }
  });
});
