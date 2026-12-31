// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SOL_DEVNET_GENESIS, SUI_TESTNET_CHAIN_ID } from '../test/chain-fixtures.ts';
import {
  buildEvmAddChainParams,
  findSourceProblem,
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

  it('leave out the node of Solana that refuses every website', () => {
    expect(getRpcUrlsForNetwork('solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp')).toEqual([
      'https://solana-rpc.publicnode.com',
    ]);
  });

  it('start with the one that the visitor saved last', () => {
    const [first] = getRpcUrlsForNetwork(BASE);
    saveCustomRpcUrl(BASE, 'https://older.example.test');
    saveCustomRpcUrl(BASE, OWN);
    saveCustomRpcUrl(BASE, 'https://older.example.test');

    expect(getRpcUrlsForNetwork(BASE).slice(0, 3)).toEqual(['https://older.example.test', OWN, first]);
    expect(getRpcUrlsForNetwork('eip155:1')).not.toContain(OWN);
  });

  it('no longer have the ones that showed another contract when another one was chosen', () => {
    saveCustomRpcUrl(BASE, 'https://bad.example.test/v1?key=abc');
    saveCustomRpcUrl(BASE, 'https://older.example.test');
    saveCustomRpcUrl(BASE, OWN, ['bad.example.test']);

    expect(getRpcUrlsForNetwork(BASE).slice(0, 2)).toEqual([OWN, 'https://older.example.test']);
    expect(getRpcUrlsForNetwork(BASE)).not.toContain('https://bad.example.test/v1?key=abc');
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

describe('a source that the visitor typed in', () => {
  const SOLANA_DEVNET = 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1';
  const SOLANA_MAINNET = 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp';
  const onBase = { eth_chainId: '0x2105', eth_getBalance: '0x0' };

  const answering = (answers: Readonly<Record<string, unknown>>): void => {
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) => {
      const question = init.body as string;
      const [, result] = Object.entries(answers).find(([name]) => question.includes(name)) ?? [];
      return Promise.resolve(Response.json({ jsonrpc: '2.0', id: 1, result, data: result }));
    });
  };

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([
    [BASE, onBase],
    ['eip155:137', { ...onBase, eth_chainId: '0x89' }],
    [SOLANA_DEVNET, { getGenesisHash: SOL_DEVNET_GENESIS }],
    [SUI_TESTNET, { chainIdentifier: { chainIdentifier: SUI_TESTNET_CHAIN_ID } }],
  ])('is fine when it serves %s', async (caip2, answers) => {
    answering(answers);
    expect(await findSourceProblem(caip2, OWN)).toBeUndefined();
  });

  it.each([
    [BASE, { ...onBase, eth_chainId: '0x89' }],
    [SOLANA_MAINNET, { getGenesisHash: SOL_DEVNET_GENESIS }],
    ['sui:mainnet', { chainIdentifier: { chainIdentifier: SUI_TESTNET_CHAIN_ID } }],
  ])('is of another network when that is not %s', async (caip2, answers) => {
    answering(answers);
    expect(await findSourceProblem(caip2, OWN)).toBe('another_network');
  });

  it.each([BASE, SOLANA_MAINNET, 'sui:mainnet'])('gives no answer about %s when it is down', async (caip2) => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));
    expect(await findSourceProblem(caip2, OWN)).toBe('no_answer');
  });
});
