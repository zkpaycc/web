import { CORE_TERM_TAGS, FAMILY_CODES, decodeId, encodeId, type IdFields } from '@zkpay/core';
import type { MintedId } from '@zkpay/sdk/mint';
import { beforeAll, describe, expect, it } from 'vitest';
import { SOL_DEST, SUI_DEST } from '../test/chain-fixtures.ts';
import { BASE, MERCHANT, SOLANA, SUI, mint, termsOf } from '../test/payments.ts';
import { readPaymentTerms } from './terms.ts';

const changed = ({ id }: MintedId, changes: Partial<IdFields>): string =>
  encodeId({ ...decodeId(id).fields, ...changes });

let onBase: MintedId;
let onSolana: MintedId;
beforeAll(async () => {
  [onBase, onSolana] = await Promise.all([mint(), mint({ network: SOLANA })]);
});

describe('readPaymentTerms, from the link alone', () => {
  it('knows what a payment asks for, and by which names people know it', () => {
    expect(termsOf(` ${onBase.id.toUpperCase()} `)).toMatchObject({
      id: onBase.id,
      family: 'eip155',
      digestHex: onBase.digest,
      paymentRef: onBase.ref,
      coin: { symbol: 'USDC', decimals: 6, isNative: false },
      destination: MERCHANT,
      caseSensitive: false,
      display: {
        caip2: BASE,
        networkName: 'Base',
        testnet: false,
        contractAddress: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
      },
    });
  });

  it.each([
    [SOLANA, 'USDC', { symbol: 'USDC', decimals: 6 }, 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', SOL_DEST],
    [SOLANA, 'SOL', { symbol: 'SOL', decimals: 9 }, undefined, SOL_DEST],
    [
      SUI,
      'USDC',
      { symbol: 'USDC', decimals: 6 },
      '0xdba34672e30cb065b1f93e3ab55318768fd6fef66c15942c9f7cb846e2f900e7::usdc::USDC',
      SUI_DEST,
    ],
    [SUI, 'SUI', { symbol: 'SUI', decimals: 9 }, undefined, SUI_DEST],
    ['eip155:56', 'BNB', { symbol: 'BNB', decimals: 18 }, undefined, MERCHANT],
  ])('knows the coin of a payment on %s in %s', async (network, asset, coin, contractAddress, destination) => {
    const terms = termsOf((await mint({ network, asset })).id);

    expect(terms.coin).toEqual({ ...coin, isNative: contractAddress === undefined });
    expect(terms.display.contractAddress).toBe(contractAddress);
    expect(terms.destination).toBe(destination);
  });

  it('gives a network and a token that the registry does not list no name', () => {
    const token = new Uint8Array(20).fill(0x11);
    const { coin, display } = termsOf(
      changed(onBase, { networkRef: Uint8Array.of(0x89), terms: [{ tag: CORE_TERM_TAGS.asset, value: token }] }),
    );

    expect(display).toMatchObject({ caip2: 'eip155:137', networkName: 'eip155:137', testnet: false });
    expect(coin).toEqual({ symbol: undefined, decimals: 0, isNative: false });
    expect(display.contractAddress).toBe(`0x${'11'.repeat(20)}`);
  });

  it.each([
    ['an EVM network', () => onBase, new Uint8Array([0x89]), 18],
    ['another Solana cluster', () => onSolana, new Uint8Array(32).fill(5), 9],
  ])('counts the coin of %s in its usual units, even if the registry does not list it', (_network, payment, networkRef, decimals) => {
    const { coin } = termsOf(changed(payment(), { networkRef, terms: [] }));

    expect(coin).toEqual({ symbol: undefined, decimals, isNative: true });
  });

  it('stops only the checkout at a term that it must understand and does not', () => {
    const { terms } = decodeId(onBase.id).fields;
    const id = changed(onBase, { terms: [...terms, { tag: 0x80, value: Uint8Array.of(1) }] });

    expect(readPaymentTerms(id)).toMatchObject({ ok: false, stop: { kind: 'unknown_term', tags: [0x80] } });
    expect(readPaymentTerms(id, 'explorer').ok).toBe(true);
  });

  it('names the scheme of a payment whose address it cannot compute', () => {
    const id = changed(onBase, {
      family: FAMILY_CODES.near,
      networkRef: new TextEncoder().encode('mainnet'),
      anchor: new Uint8Array(32).fill(1),
      destination: new TextEncoder().encode('shop.near'),
      terms: [],
    });

    expect(readPaymentTerms(id)).toMatchObject({
      ok: false,
      stop: { kind: 'unsupported', reason: 'Unsupported scheme near/1' },
    });
  });

  it.each([
    ['damaged', (id: string) => id.slice(0, -1)],
    ['damaged', () => 'hello'],
    ['mixed_case', (id: string) => id.slice(0, -4) + id.slice(-4).toUpperCase()],
  ])('stops at a text that is %s', (kind, spoil) => {
    expect(readPaymentTerms(spoil(onBase.id))).toEqual({ ok: false, stop: { kind } });
  });
});
