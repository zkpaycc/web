// @vitest-environment jsdom
import type { Eip155Reader } from '@zkpay/core';
import type { MintedId } from '@zkpay/sdk/mint';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  SILENT_READER,
  createEip155FixtureReader,
  createSolanaFixtureReader,
  createSuiFixtureReader,
  slowNetwork,
} from '../../test/chain-fixtures.ts';
import { SOLANA, SUI, mint, termsOf } from '../../test/payments.ts';
import type { NetworkSource } from '../network-sources.ts';
import { createChainFacts, type ChainFacts } from './chain-facts.ts';

const SECOND = 1_000;

const holding = (balance: bigint): Eip155Reader => createEip155FixtureReader({ balance });
const EMPTY_BUT_USED: Eip155Reader = { ...holding(0n), getCode: () => Promise.resolve(Uint8Array.of(0x60)) };

/** What the node says from now on. */
let node: Eip155Reader;
const reader: Eip155Reader = {
  getBalance: (address) => node.getBalance(address),
  getCode: (address) => node.getCode(address),
  call: (request) => node.call(request),
};

const fetchFn = vi.fn<typeof fetch>();
let leave: () => void;
let facts: () => ChainFacts;

const pass = (ms: number): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);
const sourceOf = (nodeReader: unknown, index: number): NetworkSource => {
  const host = `node-${String(index + 1)}.example.test`;
  return { url: `https://${host}/`, host, reader: nodeReader };
};
const look = ({ id, deposit }: MintedId, ...readers: readonly unknown[]): Promise<unknown> => {
  const store = createChainFacts({ ...termsOf(id), deposit, sources: readers.map(sourceOf) }, fetchFn);
  leave = store.subscribe(() => undefined);
  facts = store.getSnapshot;
  return pass(0);
};

beforeEach(() => {
  vi.useFakeTimers();
  fetchFn.mockReset();
});

afterEach(() => {
  leave();
  vi.useRealTimers();
});

describe('createChainFacts', () => {
  it('tells what is at the address', async () => {
    await look(await mint(), holding(10_000_000n));

    expect(facts()).toEqual({ kind: 'known', highestBalance: 10_000_000n, wasUsedBefore: false });
  });

  it('knows an address where nothing has ever happened', async () => {
    await look(await mint(), holding(0n));

    expect(facts()).toEqual({ kind: 'known', highestBalance: 0n, wasUsedBefore: false });
  });

  it('sees money arrive, and remembers it when a forward empties the address again', async () => {
    node = holding(0n);
    await look(await mint(), reader);

    node = holding(25_000_000n);
    await pass(15 * SECOND);
    expect(facts()).toMatchObject({ highestBalance: 25_000_000n });

    node = holding(0n);
    await pass(15 * SECOND);
    expect(facts()).toMatchObject({ highestBalance: 25_000_000n });
  });

  it('is silent after four seconds without an answer, and still takes a late one', async () => {
    const slow = slowNetwork(holding(1n));
    await look(await mint(), slow.reader);
    await pass(4 * SECOND - 1);
    expect(facts()).toEqual({ kind: 'pending' });
    await pass(1);
    expect(facts()).toEqual({ kind: 'silent' });

    slow.answer();
    await pass(0);

    expect(facts()).toMatchObject({ kind: 'known', highestBalance: 1n });
  });

  it('is silent as soon as every source has failed, and asks them again later', async () => {
    node = SILENT_READER;
    await look(await mint(), reader, SILENT_READER);
    expect(facts()).toEqual({ kind: 'silent' });

    node = holding(7n);
    await pass(15 * SECOND);

    expect(facts()).toMatchObject({ kind: 'known', highestBalance: 7n });
  });

  it('keeps what it knows when the network falls silent', async () => {
    node = holding(25_000_000n);
    await look(await mint(), reader);

    node = SILENT_READER;
    await pass(15 * SECOND);

    expect(facts()).toMatchObject({ kind: 'known', highestBalance: 25_000_000n });
  });

  it('looks no more once the page is left', async () => {
    node = holding(0n);
    await look(await mint(), reader);
    leave();
    node = holding(25_000_000n);

    await pass(15 * SECOND);

    expect(facts()).toMatchObject({ highestBalance: 0n });
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('createChainFacts, at an empty address that was used before', () => {
  const EMPTIED: ChainFacts = { kind: 'known', highestBalance: 0n, wasUsedBefore: true };

  it('knows it by the contract that the first forward leaves on an EVM network', async () => {
    await look(await mint(), EMPTY_BUT_USED);

    expect(facts()).toEqual(EMPTIED);
  });

  it.each([
    ['the token account for a token', 'USDC', ({ extras }: MintedId['deposit']) => extras['depositAta']],
    ['the address itself for SOL', 'SOL', ({ address }: MintedId['deposit']) => address],
  ])('knows it on Solana by a transaction of %s', async (_account, asset, usedAccountOf) => {
    const payment = await mint({ network: SOLANA, asset });
    const usedAccount = usedAccountOf(payment.deposit);

    await look(payment, {
      ...createSolanaFixtureReader(),
      getSignaturesForAddress: (address: string) =>
        Promise.resolve(address === usedAccount ? [{ signature: 'signature', slot: 1n, err: null }] : []),
    });

    expect(facts()).toEqual(EMPTIED);
  });

  it('knows it on Sui by a transaction that touched the address', async () => {
    const payment = await mint({ network: SUI });
    fetchFn.mockImplementation((_url, init) => {
      const { variables } = JSON.parse(init?.body as string) as { variables: { address: string } };
      const nodes = variables.address === payment.deposit.address ? [{ digest: 'digest' }] : [];
      return Promise.resolve(Response.json({ data: { transactions: { nodes } } }));
    });

    await look(payment, createSuiFixtureReader());

    expect(facts()).toEqual(EMPTIED);
    expect(fetchFn).toHaveBeenCalledWith('https://node-1.example.test/', expect.anything());
  });

  it.each([
    ['refuses to answer', () => new Response(null, { status: 502 })],
    ['answers with an error', () => Response.json({ data: null, errors: [{ message: 'Too many requests' }] })],
  ])('asks the next Sui source when one %s', async (_trouble, trouble) => {
    fetchFn.mockImplementation((url) =>
      Promise.resolve(
        url === 'https://node-1.example.test/'
          ? trouble()
          : Response.json({ data: { transactions: { nodes: [{ digest: 'digest' }] } } }),
      ),
    );

    await look(await mint({ network: SUI }), createSuiFixtureReader(), createSuiFixtureReader());

    expect(facts()).toEqual(EMPTIED);
  });

  it('does not count on a source that knows the balance but not the past', async () => {
    const withoutPast = { ...holding(0n), getCode: () => Promise.reject(new TypeError('Failed to fetch')) };
    await look(await mint(), withoutPast);
    expect(facts()).toEqual({ kind: 'silent' });
    leave();

    await look(await mint(), withoutPast, EMPTY_BUT_USED);

    expect(facts()).toEqual(EMPTIED);
  });

  it('remembers it when a later answer comes from a node that is behind', async () => {
    node = EMPTY_BUT_USED;
    await look(await mint(), reader);

    node = holding(0n);
    await pass(15 * SECOND);

    expect(facts()).toEqual(EMPTIED);
  });

  it('does not ask for the past of an address that takes any amount', async () => {
    await look(await mint({ amount: null }), EMPTY_BUT_USED);

    expect(facts()).toEqual({ kind: 'known', highestBalance: 0n, wasUsedBefore: false });
  });
});
