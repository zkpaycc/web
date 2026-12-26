import type { Deposit, Eip155Reader, SolanaReader } from '@zkpay/core';
import type { VerifiedPayment } from '../address-check.ts';
import { readBalancesFrom, sumOf } from '../balances.ts';
import { firstAnswer, type NetworkSource } from '../network-sources.ts';
import { createStore, type Store } from '../store.ts';
import { answerInTime } from '../timer.ts';
import { fetchJson } from '../tx-readers.ts';
import { repeatWhileVisible } from '../while-visible.ts';

const LOOK_EVERY_MS = 15_000;

interface KnownFacts {
  readonly kind: 'known';
  /** The most that this visit has seen, because a forward empties the address again. */
  readonly highestBalance: bigint;
  /** Something has happened at the empty address, so it may have been paid already. */
  readonly wasUsedBefore: boolean;
}

export type ChainFacts = { readonly kind: 'pending' | 'silent' } | KnownFacts;

type WatchedPayment = Pick<VerifiedPayment, 'adapter' | 'decoded' | 'deposit' | 'display' | 'family' | 'sources'>;

/** What the network alone tells about a payment that zkpay doesn't know. */
export function createChainFacts(payment: WatchedPayment, fetchFn: typeof fetch): Store<ChainFacts> {
  return createStore<ChainFacts>({ kind: 'pending' }, ({ get, set, fail }) => {
    const looks = repeatWhileVisible(async (left) => {
      const sighting = firstAnswer(payment.sources, (source) => lookThrough(source, payment, fetchFn));
      await answerInTime(sighting, left, (reading) => {
        if (reading !== undefined) set(afterSighting(get(), reading.answer));
        else if (get().kind === 'pending') set({ kind: 'silent' });
      });
      return LOOK_EVERY_MS;
    }, fail);
    return looks.stop;
  });
}

interface Sighting {
  readonly balance: bigint;
  readonly wasUsedBefore: boolean;
}

function afterSighting(facts: ChainFacts, { balance, wasUsedBefore }: Sighting): KnownFacts {
  if (facts.kind !== 'known') return { kind: 'known', highestBalance: balance, wasUsedBefore };
  return {
    kind: 'known',
    highestBalance: balance > facts.highestBalance ? balance : facts.highestBalance,
    wasUsedBefore: wasUsedBefore || facts.wasUsedBefore,
  };
}

/** An empty address is either still unpaid or already forwarded, and only its past can tell. */
async function lookThrough(source: NetworkSource, payment: WatchedPayment, fetchFn: typeof fetch): Promise<Sighting> {
  const balance = sumOf(await readBalancesFrom(source.reader, payment));
  const isPastNeeded = balance === 0n && payment.decoded.terms.amount !== undefined;
  return { balance, wasUsedBefore: isPastNeeded && (await hasPast(source, payment, fetchFn)) };
}

function hasPast(
  { reader, url }: NetworkSource,
  { deposit, family }: WatchedPayment,
  fetchFn: typeof fetch,
): Promise<boolean> {
  switch (family) {
    case 'eip155':
      return hasCode(reader as Eip155Reader, deposit.address);
    case 'solana':
      return hasSignature(reader as SolanaReader, tokenAccountOf(deposit) ?? deposit.address);
    case 'sui':
      return hasSuiTransaction(url, deposit.address, fetchFn);
  }
}

/** The first forward puts the contract at its address. */
async function hasCode(reader: Eip155Reader, address: string): Promise<boolean> {
  return (await reader.getCode(address)).length > 0;
}

async function hasSignature(reader: SolanaReader, address: string): Promise<boolean> {
  return (await reader.getSignaturesForAddress(address, { limit: 1 })).length > 0;
}

function tokenAccountOf({ extras: { depositAta } }: Deposit): string | undefined {
  return typeof depositAta === 'string' ? depositAta : undefined;
}

const LAST_SUI_TRANSACTION = `query ($address: SuiAddress!) {
  transactions(last: 1, filter: { affectedAddress: $address }) {
    nodes { digest }
  }
}`;

interface LastSuiTransaction {
  readonly data?: { readonly transactions?: { readonly nodes: readonly unknown[] } | null } | null;
}

async function hasSuiTransaction(url: string, address: string, fetchFn: typeof fetch): Promise<boolean> {
  const answer = await fetchJson<LastSuiTransaction>(url, fetchFn, {
    method: 'POST',
    body: JSON.stringify({ query: LAST_SUI_TRANSACTION, variables: { address } }),
  });
  const transactions = answer?.data?.transactions;
  if (transactions === undefined || transactions === null) throw new Error('The source could not list transactions');
  return transactions.nodes.length > 0;
}
