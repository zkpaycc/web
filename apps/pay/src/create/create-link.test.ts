import type { Eip155Reader } from '@zkpay/core';
import { describe, expect, it } from 'vitest';
import {
  SOL_DEST,
  SOL_PROGRAM_ID,
  SUI_DEST,
  SUI_REGISTRY_ID,
  createEip155FixtureReader,
  createSolanaFixtureReader,
  createSuiFixtureReader,
} from '../../test/chain-fixtures.ts';
import { IN_ENGLISH } from '../../test/english.ts';
import { BASE, MERCHANT, SOLANA, SUI } from '../../test/payments.ts';
import { everythingOpen } from '../../test/registries.ts';
import type { PipelineOptions } from '../pipeline.ts';
import { createLink, type LinkOutcome } from './create-link.ts';
import { newDraft, onNetwork, readDraft } from './draft.ts';

const registry = everythingOpen();

function create(network: string, address: string, options: PipelineOptions): Promise<LinkOutcome> {
  const draft = { ...onNetwork(registry, newDraft(registry), network), address };
  const { terms } = readDraft(draft, registry, IN_ENGLISH);
  if (terms === undefined) throw new Error('The draft is wrong');
  return createLink(terms, registry, options);
}

const evmReader = (changes: Partial<Eip155Reader> = {}): PipelineOptions => ({
  openReader: () => ({ ...createEip155FixtureReader(), ...changes }),
});

describe('createLink', () => {
  it.each([
    [BASE, MERCHANT, createEip155FixtureReader()],
    [SOLANA, SOL_DEST, createSolanaFixtureReader()],
    [SUI, SUI_DEST, createSuiFixtureReader()],
  ])('makes an id on %s that asks for what the draft said', async (network, address, reader) => {
    const outcome = await create(network, address, { openReader: () => reader });

    if (outcome.kind !== 'created') throw new Error(outcome.kind);
    const { terms, isContract } = outcome.link;
    expect(terms.display.caip2).toBe(network);
    expect(terms.coin.symbol).toBe('USDC');
    expect(terms.destination).toBe(address);
    expect(terms.decoded.terms.amount).toBe(10_000_000n);
    expect(isContract).toBe(false);
  });

  it('makes another id every time', async () => {
    const ids = await Promise.all([create(BASE, MERCHANT, evmReader()), create(BASE, MERCHANT, evmReader())]);

    expect(new Set(ids.map((outcome) => outcome.kind === 'created' && outcome.link.minted.id)).size).toBe(2);
  });

  it.each([
    ['a contract that refuses the coin', BASE, MERCHANT, evmReader({ call: () => Promise.resolve(Uint8Array.of(0)) }), 'destination_rejects_native'],
    ['a Solana program', SOLANA, SOL_PROGRAM_ID, { openReader: () => createSolanaFixtureReader() }, 'destination_executable'],
    ['an object on Sui', SUI, SUI_REGISTRY_ID, { openReader: () => createSuiFixtureReader() }, 'destination_is_object'],
  ])('makes none for %s', async (_what, network, address, options, code) => {
    expect(await create(network, address, options)).toEqual({ kind: 'refused', code });
  });

  it('makes none when nobody could check the address', async () => {
    const isDown = (): Promise<never> => Promise.reject(new Error('timeout'));

    expect(await create(BASE, MERCHANT, evmReader({ call: isDown, getCode: isDown }))).toEqual({ kind: 'unchecked' });
  });

  it('says when the address is a contract', async () => {
    const outcome = await create(BASE, MERCHANT, evmReader({ getCode: () => Promise.resolve(Uint8Array.of(1)) }));

    expect(outcome).toMatchObject({ kind: 'created', link: { isContract: true } });
  });

  it('still makes the link when nobody could tell whether the address is a contract', async () => {
    const outcome = await create(BASE, MERCHANT, evmReader({ getCode: () => Promise.reject(new Error('timeout')) }));

    expect(outcome).toMatchObject({ kind: 'created', link: { isContract: false } });
  });
});
