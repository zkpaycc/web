// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import {
  buildEvmAddChainParams,
  getRecoverRpcUrl,
  getRpcUrlsForNetwork,
  isRpcUrl,
  saveCustomRpcUrl,
} from './rpc.ts';

const SAVED = 'zkpay.customRpcs.v2';
const BASE = 'eip155:8453';
const SUI_TESTNET = 'sui:testnet';
const OWN = 'https://rpc.example.test';

const saveByHand = (value: string): void => {
  localStorage.setItem(SAVED, value);
};

afterEach(() => {
  localStorage.clear();
});

describe('isRpcUrl', () => {
  it.each(['https://rpc.example.test', 'http://127.0.0.1:8545', 'https://rpc.example.test/v1?key=abc'])('takes %s', (url) => {
    expect(isRpcUrl(url)).toBe(true);
  });

  it.each(['', 'rpc.example.test', 'ftp://rpc.example.test', 'javascript:alert(1)', 'https://user:pass@rpc.example.test'])(
    'refuses "%s"',
    (url) => {
      expect(isRpcUrl(url)).toBe(false);
    },
  );
});

describe('the sources of a network', () => {
  it('are public ones for every network, and only GraphQL ones for Sui', () => {
    expect(getRpcUrlsForNetwork(BASE).length).toBeGreaterThan(1);
    expect(getRpcUrlsForNetwork('sui:mainnet')).toEqual(['https://graphql.mainnet.sui.io/graphql']);
    expect(getRpcUrlsForNetwork(SUI_TESTNET)).toEqual(['https://graphql.testnet.sui.io/graphql']);
  });

  it('start with the one that the visitor saved last', () => {
    const [first] = getRpcUrlsForNetwork(BASE);
    saveCustomRpcUrl(BASE, 'https://older.example.test');
    saveCustomRpcUrl(BASE, OWN);
    saveCustomRpcUrl(BASE, 'https://older.example.test');

    expect(getRpcUrlsForNetwork(BASE).slice(0, 3)).toEqual(['https://older.example.test', OWN, first]);
    expect(getRpcUrlsForNetwork('eip155:1')).not.toContain(OWN);
  });

  it('are only the chosen ones where this visit has chosen some', () => {
    saveCustomRpcUrl(BASE, 'https://saved.example.test');

    expect(getRpcUrlsForNetwork(BASE, { [BASE]: [OWN, OWN] })).toEqual([OWN]);
    expect(getRpcUrlsForNetwork(BASE, { 'eip155:1': [OWN] })).not.toContain(OWN);
  });

  it('leave out a saved one that this page can not read', () => {
    saveByHand(
      JSON.stringify({
        [BASE]: ['https://user:pass@rpc.example.test', OWN],
        [SUI_TESTNET]: ['https://fullnode.testnet.sui.io:443', 'https://sui.example.test/rpc'],
      }),
    );

    expect(getRpcUrlsForNetwork(BASE)[0]).toBe(OWN);
    expect(getRpcUrlsForNetwork(SUI_TESTNET)).toEqual([
      'https://sui.example.test/rpc',
      'https://graphql.testnet.sui.io/graphql',
    ]);
  });

  it.each(['{', 'null', '7'])('are the public ones when the saved text is %s', (text) => {
    const usual = getRpcUrlsForNetwork(BASE);
    saveByHand(text);
    expect(getRpcUrlsForNetwork(BASE)).toEqual(usual);
  });
});

describe('the source for the recovery command', () => {
  it('is a gRPC node on Sui, which the command needs, and the one in use elsewhere', () => {
    expect(getRecoverRpcUrl(SUI_TESTNET, 'https://graphql.testnet.sui.io/graphql')).toBe('https://fullnode.testnet.sui.io:443');
    expect(getRecoverRpcUrl(BASE, OWN)).toBe(OWN);
  });
});

describe('what a wallet needs to add a network', () => {
  it('has its name, coin, sources and block explorer', () => {
    expect(buildEvmAddChainParams('eip155:97', { 'eip155:97': [OWN] })).toEqual({
      chainName: 'BNB Smart Chain Testnet',
      nativeCurrency: { name: 'Testnet BNB', symbol: 'tBNB', decimals: 18 },
      rpcUrls: [OWN],
      blockExplorerUrls: ['https://testnet.bscscan.com'],
    });
  });

  it('does not exist for a network that the registry does not list, or that is not an EVM one', () => {
    expect(buildEvmAddChainParams('eip155:424242')).toBeUndefined();
    expect(buildEvmAddChainParams(SUI_TESTNET)).toBeUndefined();
  });
});
