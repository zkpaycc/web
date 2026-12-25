import { mintId, type MintParams, type MintedId } from '@zkpay/sdk/mint';
import { SOL_DEST, SUI_DEST, buildActiveSnapshot } from './chain-fixtures.ts';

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
