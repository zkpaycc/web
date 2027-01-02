import type { Eip155Reader } from '@zkpay/chains/evm';
import { FAMILY_CODES, decodeId, encodeId, type Term } from '@zkpay/core';
import { NETWORKS } from '@zkpay/registry';
import { mintId, type MintParams, type MintedId } from '@zkpay/sdk/mint';
import { SOL_DEST, SUI_DEST, buildActiveSnapshot, createEip155FixtureReader } from './chain-fixtures.ts';

export const { BASE, BSC, SOLANA_MAINNET: SOLANA, SOLANA_DEVNET, SUI_MAINNET: SUI, SUI_TESTNET } = NETWORKS;
export const MERCHANT = '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC';

const RECIPIENTS: Readonly<Record<string, string>> = {
  [SOLANA]: SOL_DEST,
  [SOLANA_DEVNET]: SOL_DEST,
  [SUI]: SUI_DEST,
  [SUI_TESTNET]: SUI_DEST,
};
const SNAPSHOT = buildActiveSnapshot();

interface WantedPayment extends Omit<Partial<MintParams>, 'network' | 'amount'> {
  readonly network?: string;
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
