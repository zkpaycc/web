import type { Eip155Reader, SolanaReader } from '@zkpay/core';
import { TOKEN_2022_PROGRAM_ID, TOKEN_PROGRAM_ID } from '@zkpay/sdk/solana';
import { describe, expect, it } from 'vitest';
import {
  SILENT_READER,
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
import { OTHER_TOKEN, newDraft, onNetwork, readDraft, type LinkDraft } from './draft.ts';

const registry = everythingOpen();
const UNLISTED_MINT = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';
const INITIALIZED_MINT = new Uint8Array(82).fill(1, 45, 46);

function create(
  network: string,
  address: string,
  options: PipelineOptions,
  changes: Partial<LinkDraft> = {},
): Promise<LinkOutcome> {
  const draft = { ...onNetwork(registry, newDraft(registry), network), address, ...changes };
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
    ['a token contract', BASE, MERCHANT, evmReader({ call: () => Promise.resolve(Uint8Array.of(2)) }), 'destination_is_token'],
    ['a Solana program', SOLANA, SOL_PROGRAM_ID, { openReader: () => createSolanaFixtureReader() }, 'destination_executable'],
    ['an object on Sui', SUI, SUI_REGISTRY_ID, { openReader: () => createSuiFixtureReader() }, 'destination_is_object'],
  ])('makes none for %s', async (_what, network, address, options, code) => {
    expect(await create(network, address, options)).toEqual({ kind: 'refused', code });
  });

  it('makes none when nobody could check the address', async () => {
    expect(await create(BASE, MERCHANT, { openReader: () => SILENT_READER })).toEqual({ kind: 'unchecked' });
  });

  describe('for a Solana token that the registry does not list', () => {
    const createWhen = (lookUpToken: () => ReturnType<SolanaReader['getAccountInfo']>): Promise<LinkOutcome> => {
      const reader = createSolanaFixtureReader();
      const getAccountInfo: SolanaReader['getAccountInfo'] = (address) =>
        address === UNLISTED_MINT ? lookUpToken() : reader.getAccountInfo(address);
      return create(
        SOLANA,
        SOL_DEST,
        { openReader: () => ({ ...reader, getAccountInfo }) },
        { asset: OTHER_TOKEN, tokenAddress: UNLISTED_MINT },
      );
    };

    it.each([
      ['the classic token program', TOKEN_PROGRAM_ID, 0],
      ['Token-2022', TOKEN_2022_PROGRAM_ID, 1],
    ])('asks for the token of %s when the mint belongs to that', async (_program, owner, program) => {
      const outcome = await createWhen(() =>
        Promise.resolve({ owner, data: INITIALIZED_MINT, lamports: 1n, executable: false }),
      );

      if (outcome.kind !== 'created') throw new Error(outcome.kind);
      expect(outcome.link.terms.decoded.terms.asset?.[0]).toBe(program);
      expect(outcome.link.terms.display.contractAddress).toBe(UNLISTED_MINT);
    });

    it('makes none when the address is no token', async () => {
      expect(await createWhen(() => Promise.resolve(null))).toEqual({ kind: 'not_a_token' });
    });

    it('makes none when nobody could look the token up', async () => {
      expect(await createWhen(() => Promise.reject(new Error('timeout')))).toEqual({ kind: 'unchecked' });
    });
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
