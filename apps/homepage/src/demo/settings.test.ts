import { describe, expect, it } from 'vitest';
import { findEndpoints, listDemoNetworks } from './settings.ts';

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
