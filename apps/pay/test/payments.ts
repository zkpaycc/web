import { FAMILY_CODES, decodeId, encodeId, type Eip155Reader, type Term } from '@zkpay/core';
import { mintId, type MintParams, type MintedId } from '@zkpay/sdk/mint';
import { readPaymentTerms, type PaymentTerms } from '../src/terms.ts';
import { SOL_DEST, SUI_DEST, buildActiveSnapshot, createEip155FixtureReader } from './chain-fixtures.ts';

export const BASE = 'eip155:8453';
export const SOLANA = 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp';
export const SOLANA_DEVNET = 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1';
export const SUI = 'sui:mainnet';
export const MERCHANT = '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC';

const RECIPIENTS: Readonly<Record<string, string>> = { [SOLANA]: SOL_DEST, [SOLANA_DEVNET]: SOL_DEST, [SUI]: SUI_DEST };
const SNAPSHOT = buildActiveSnapshot();

interface WantedPayment extends Omit<Partial<MintParams>, 'network' | 'amount'> {
  readonly network?: string;
  /** Null for a payment that takes any amount. */
  readonly amount?: bigint | null;
}

export function mint({ network = BASE, asset = 'USDC', amount = 25_000_000n, ...rest }: WantedPayment = {}): Promise<MintedId> {
  return mintId(
    { network, asset, ...(amount === null ? {} : { amount }), ...rest },
    { destination: RECIPIENTS[network] ?? MERCHANT, snapshot: SNAPSHOT },
  );
}

export const NEAR_PAYMENT_ID = encodeId({
  family: FAMILY_CODES.near,
  scheme: 1,
  networkRef: new TextEncoder().encode('mainnet'),
  anchor: new Uint8Array(32).fill(0xa8),
  destination: new TextEncoder().encode('shop.near'),
  nonce: new Uint8Array(16).fill(0x42),
});

export function withTerm({ id }: Pick<MintedId, 'id'>, term: Term): string {
  const { fields } = decodeId(id);
  return encodeId({ ...fields, terms: [...fields.terms, term] });
}

export function evmNetworkOf({ deposit }: MintedId, balance = 0n): Eip155Reader {
  return createEip155FixtureReader({ deposit: deposit.address, balance });
}

export function termsOf(id: string): PaymentTerms {
  const reading = readPaymentTerms(id);
  if (!reading.ok) throw new Error(`This id has no terms: ${reading.stop.kind}`);
  return reading.terms;
}
