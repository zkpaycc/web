import {
  createAdapterSet,
  decodeId,
  digest,
  digestHex,
  paymentRef,
  toCaip19,
  toCaip2,
} from '@zkpay/core';
import { getSnapshot, NETWORKS, SUI_NETWORK_REF_MAP } from '@zkpay/registry';
import { eip155Adapter } from '@zkpay/sdk/evm';
import { mintId } from '@zkpay/sdk/mint';
import { solanaAdapter } from '@zkpay/sdk/solana';
import { suiAdapter } from '@zkpay/sdk/sui';
import type { Destination, Payment, Transfer } from '../src/api/types.ts';

export const REGISTRY = getSnapshot();

export const MY_ADDRESSES = {
  eip155: '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC',
  solana: '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM',
  sui: `0x${'ab'.repeat(32)}`,
} as const;

export const CUSTOMER = '0x90F79bf6EB2c4f870365E785982E1f101E93b906';

const NETWORK_IDS = {
  eip155: NETWORKS.BASE_SEPOLIA,
  solana: NETWORKS.SOLANA_DEVNET,
  sui: NETWORKS.SUI_TESTNET,
} as const;

type FamilyName = keyof typeof MY_ADDRESSES;

export interface PaymentToMake {
  readonly family?: FamilyName;
  readonly symbol?: string;
  readonly amount?: string;
  readonly destination?: string;
}

function assetIdOf(network: string, symbol: string): string {
  const asset = REGISTRY.assets.find((a) => a.network === network && a.symbol === symbol);
  if (asset === undefined) throw new Error(`The registry has no ${symbol} on ${network}`);
  return asset.id;
}

export async function paymentWith(
  { family = 'eip155', symbol = 'USDC', amount, destination }: PaymentToMake = {},
  overrides: Partial<Payment> = {},
): Promise<Payment> {
  const network = NETWORK_IDS[family];
  const { id, deposit } = await mintId(
    { network, asset: assetIdOf(network, symbol), ...(amount === undefined ? {} : { amount }) },
    { destination: destination ?? MY_ADDRESSES[family], snapshot: REGISTRY },
  );
  return { ...paymentFromId(id), deposit_address: deposit.address, ...overrides };
}

const ADAPTERS = createAdapterSet([eip155Adapter, solanaAdapter, suiAdapter]);

export function paymentFromId(id: string): Payment {
  const { fields, terms, payload, familyName = '' } = decodeId(id);
  const network = toCaip2(fields.family, fields.networkRef, SUI_NETWORK_REF_MAP) ?? '';
  const address = ADAPTERS.getByFamily(familyName)?.formatAddress(
    fields.destination,
    fields.networkRef,
  );
  const takesAnyAmount = terms.amount === undefined;
  return {
    id,
    digest: digestHex(payload),
    ref: paymentRef(digest(payload)),
    network,
    asset: toCaip19(fields.family, fields.networkRef, terms.asset, SUI_NETWORK_REF_MAP) ?? '',
    scheme: `${familyName}/${String(fields.scheme)}`,
    kind: takesAnyAmount ? 'per_customer' : 'single',
    amount: takesAnyAmount ? null : String(terms.amount),
    destination: `${network}:${address ?? ''}`,
    deposit_address: '',
    anchor: '',
    checkout_url: `https://pay.zkpay.cc/p/${id}`,
    created_at: '2026-12-18T14:00:00Z',
    destination_retired_at: null,
    exceptions: [],
    livemode: false,
    metadata: {},
    quote_expiry: null,
    received: { confirmed: '0', pending: '0' },
    redirect_url: null,
    cancel_url: null,
    return_on: 'confirmed',
    auto_redirect_seconds: 0,
    sequence: 1,
    settlement_status: 'none',
    settlements: [],
    status: takesAnyAmount ? 'arrivals' : 'waiting',
    amount_status: 'waiting',
    tolerance_bps: 0,
    transfers: [],
    owner: ownerBlock(),
  };
}

export function ownerBlock(
  overrides: Partial<NonNullable<Payment['owner']>> = {},
): NonNullable<Payment['owner']> {
  return {
    deliveries_url: '',
    reference_id: null,
    registered_via: 'dashboard',
    resolution: null,
    ...overrides,
  };
}

export function transferOf(
  payment: Payment,
  amount: string,
  overrides: Partial<Transfer> = {},
): Transfer {
  return {
    amount,
    asset: payment.asset,
    network: payment.network,
    block_number: '100',
    block_time: '2026-12-18T14:05:00Z',
    from: `${payment.network}:${CUSTOMER}`,
    match: 'expected',
    source: 'monitor',
    status: 'confirmed',
    tx_hash: `0x${'11'.repeat(32)}`,
    ...overrides,
  };
}

export function destinationRow(
  family: FamilyName = 'eip155',
  overrides: Partial<Destination> = {},
): Destination {
  const network = overrides.network ?? NETWORK_IDS[family];
  const entry = REGISTRY.networks.find((one) => one.caip2 === network);
  const livemode = overrides.livemode ?? !(entry?.testnet ?? true);
  return {
    id: `destination-${network}`,
    family,
    network,
    livemode,
    destination: `${network}:${MY_ADDRESSES[family]}`,
    status: 'active',
    owner_signature: '0x',
    signed_text: null,
    signed_by: null,
    created_at: '2026-12-18T14:00:00Z',
    updated_at: '2026-12-18T14:00:00Z',
    ...overrides,
  };
}
