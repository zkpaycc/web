import type { Eip155Reader } from '@zkpay/core';
import type { MintedId } from '@zkpay/sdk/mint';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { SILENT_READER, createEip155FixtureReader, createSolanaFixtureReader, createSuiFixtureReader } from '../test/chain-fixtures.ts';
import { SOLANA, SUI, mint, termsOf } from '../test/payments.ts';
import { readBalances, sumOf } from './balances.ts';
import type { NetworkSource } from './network-sources.ts';

const sourceOf = (host: string, reader: unknown): NetworkSource => ({ url: `https://${host}`, host, reader });

const read = ({ id, deposit }: MintedId, ...readers: readonly unknown[]) =>
  readBalances({ ...termsOf(id), deposit, sources: readers.map((reader, index) => sourceOf(`${String(index)}.example`, reader)) });

describe('readBalances', () => {
  let inUsdc: MintedId;
  let inEther: MintedId;
  beforeAll(async () => {
    [inUsdc, inEther] = await Promise.all([mint(), mint({ asset: 'ETH' })]);
  });

  it('tells what the payment address holds, and who said so', async () => {
    const balances = await read(inUsdc, SILENT_READER, createEip155FixtureReader({ balance: 5_000_000n }));

    expect(balances).toMatchObject({ answer: [{ amount: 5_000_000n }], source: { host: '1.example' } });
  });

  it.each([
    ['a token', () => inUsdc],
    ['the coin of the network', () => inEther],
  ])('has no answer about %s when nobody gives one, instead of a zero', async (_what, payment) => {
    expect(await read(payment(), SILENT_READER, SILENT_READER)).toBeUndefined();
  });

  it('asks the next source when one node cannot read the token, whatever else it knows', async () => {
    const node = createEip155FixtureReader({ balance: 1n });
    const broken: Eip155Reader = { ...node, call: () => Promise.reject(new Error('missing trie node')) };

    expect(await read(inUsdc, broken, createEip155FixtureReader({ balance: 7n }))).toMatchObject({ answer: [{ amount: 7n }] });
  });

  it('knows both forms in which Sui keeps money at an address', async () => {
    const getBalance = vi.fn(() => Promise.resolve({ totalBalance: 7n, coinObjectsBalance: 5n, addressBalance: 2n }));
    const balances = await read(await mint({ network: SUI }), { ...createSuiFixtureReader(), getBalance });

    expect(balances?.answer).toMatchObject([
      { form: 'coin-objects', amount: 5n },
      { form: 'address-balance', amount: 2n },
    ]);
    expect(sumOf(balances?.answer ?? [])).toBe(7n);
  });

  it('takes a token account that nobody has opened on Solana for empty', async () => {
    const balances = await read(await mint({ network: SOLANA }), createSolanaFixtureReader());

    expect(sumOf(balances?.answer ?? [])).toBe(0n);
  });
});
