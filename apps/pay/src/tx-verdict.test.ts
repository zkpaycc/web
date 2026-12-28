import { NETWORKS } from '@zkpay/registry';
import { describe, expect, it } from 'vitest';
import { IN_ENGLISH } from '../test/english.ts';
import type { Coin } from './money.ts';
import { PAY_REGISTRY } from './registry.ts';
import {
  UNRECOGNISED_HASH,
  hashOfAnotherFamily,
  judge,
  judgeFruitlessSearch,
  type TxLookupExpectedContext,
} from './tx-verdict.ts';

const BASE = PAY_REGISTRY.getNetwork(NETWORKS.BASE) ?? expect.unreachable();
const ETHEREUM = PAY_REGISTRY.getNetwork(NETWORKS.ETHEREUM) ?? expect.unreachable();
const SEPOLIA = PAY_REGISTRY.getNetwork(NETWORKS.SEPOLIA) ?? expect.unreachable();
const SOLANA = PAY_REGISTRY.getNetwork(NETWORKS.SOLANA_MAINNET) ?? expect.unreachable();

const DEPOSIT = '0x9f3a6c1e5b7d2048aa61c3f09e4d7b12aa61c3f0';
const BASE_USDC = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913';
const USDC: Coin = { symbol: 'USDC', decimals: 6, isNative: false };

const EXPECTED_BASE: TxLookupExpectedContext = {
  family: 'eip155',
  caip2: NETWORKS.BASE,
  networkName: 'Base',
  testnet: false,
  depositAddress: DEPOSIT,
  expectedAssetContract: BASE_USDC,
  coin: USDC,
};

const render = (verdict: ReturnType<typeof judge>) => ({
  status: verdict.status,
  headline: verdict.headline(IN_ENGLISH),
  explanation: verdict.explanation.map((line) => line(IN_ENGLISH)),
  paymentAddress: verdict.paymentAddress,
});

describe('tx-verdict edge branches', () => {
  it('distinguishes confirmed vs unconfirmed failed transactions', () => {
    const confirmed = render(judge({ outcome: 'failed', isConfirmed: true }, BASE, EXPECTED_BASE));
    const pending = render(judge({ outcome: 'failed', isConfirmed: false }, BASE, EXPECTED_BASE));

    expect(confirmed.status).toBe('failed');
    expect(confirmed.explanation).toHaveLength(1);
    expect(pending.explanation).toHaveLength(2);
  });

  it('handles unknown outcome when confirmed vs pending and when expected is omitted', () => {
    const confirmedUnknown = render(judge({ outcome: 'unknown', isConfirmed: true }, BASE, EXPECTED_BASE));
    expect(confirmedUnknown.status).toBe('not_seen');

    const pendingUnknown = render(judge({ outcome: 'unknown', isConfirmed: false }, BASE, EXPECTED_BASE));
    expect(pendingUnknown.status).toBe('pending');

    const freeConfirmed = render(judge({ outcome: 'succeeded', isConfirmed: true, credits: [] }, BASE));
    expect(freeConfirmed.status).toBe('matched');
  });

  it('prepends network mismatch when a failed or unrelated transaction is found on another network', () => {
    const res = render(judge({ outcome: 'failed', isConfirmed: true }, ETHEREUM, EXPECTED_BASE));
    expect(res.status).toBe('failed');
    expect(res.explanation[0]).toContain('Ethereum');
    expect(res.explanation[0]).toContain('Base');
  });

  it('explains wrong network both when contracts are shared and when they are not', () => {
    const sharedExpected: TxLookupExpectedContext = {
      ...EXPECTED_BASE,
      caip2: NETWORKS.BASE_SEPOLIA,
      networkName: 'Base Sepolia',
      testnet: true,
    };
    const shared = render(
      judge({ outcome: 'succeeded', isConfirmed: true, credits: [{ to: DEPOSIT, asset: undefined }] }, SEPOLIA, sharedExpected),
    );
    expect(shared.status).toBe('wrong_network');
    expect(shared.explanation[1]).toContain('Sepolia');

    const unshared = render(
      judge({ outcome: 'succeeded', isConfirmed: true, credits: [{ to: DEPOSIT, asset: undefined }] }, ETHEREUM, EXPECTED_BASE),
    );
    expect(unshared.status).toBe('wrong_network');
    expect(unshared.explanation[1]).not.toEqual(shared.explanation[1]);
  });

  it('flags wrong token account on Solana when depositAta does not match, and adds unconfirmed caution', () => {
    const solExpected: TxLookupExpectedContext = {
      family: 'solana',
      caip2: NETWORKS.SOLANA_MAINNET,
      networkName: 'Solana',
      testnet: false,
      depositAddress: 'SolDeposit111',
      depositAta: 'ExpectedAta111',
      expectedAssetContract: 'Mint111',
      coin: USDC,
    };
    const wrongAta = render(
      judge(
        {
          outcome: 'succeeded',
          isConfirmed: false,
          credits: [{ to: 'SolDeposit111', asset: 'Mint111', tokenAccount: 'OtherAta222' }],
        },
        SOLANA,
        solExpected,
      ),
    );
    expect(wrongAta.status).toBe('wrong_account');
    expect(wrongAta.explanation).toHaveLength(2);
  });

  it('judges fruitless searches across silent expected, all silent, complete not found, and incomplete search', () => {
    expect(judgeFruitlessSearch({ unaware: ['Ethereum'], silent: ['Base'] }, EXPECTED_BASE).status).toBe('rpc_error');
    expect(judgeFruitlessSearch({ unaware: [], silent: ['Base'] }).status).toBe('rpc_error');
    expect(judgeFruitlessSearch({ unaware: ['Base', 'Ethereum'], silent: [] }).status).toBe('not_found');
    const partial = judgeFruitlessSearch({ unaware: ['Base'], silent: ['Ethereum'] });
    expect(partial.status).toBe('search_incomplete');
    expect(partial.explanation[0]?.(IN_ENGLISH)).toContain('Ethereum');
  });

  it('produces invalid_hash verdicts for unrecognised hashes and wrong families', () => {
    expect(UNRECOGNISED_HASH.status).toBe('invalid_hash');
    expect(UNRECOGNISED_HASH.headline(IN_ENGLISH)).toBeTruthy();
    const other = hashOfAnotherFamily('solana', EXPECTED_BASE);
    expect(other.status).toBe('invalid_hash');
    expect(other.headline(IN_ENGLISH)).toContain('Base');
  });
});
