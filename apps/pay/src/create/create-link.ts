import type { DestinationCheck, Eip155Reader, SolanaReader } from '@zkpay/core';
import type { Network, RegistryClient } from '@zkpay/registry';
import { mintId, type AssetInput, type MintedId } from '@zkpay/sdk/mint';
import { readSolanaTokenStandard } from '@zkpay/sdk/solana';
import { bytesToHex, hexToBytes, type Hex } from 'viem';
import { readPaymentTerms, type PaymentTerms, type PipelineOptions } from '../pipeline.ts';
import { PAY_ADAPTERS } from '../registry.ts';
import { createReaderForFamily, getRpcUrlsForNetwork } from '../rpc.ts';
import type { LinkTerms } from './draft.ts';

export interface CreatedLink {
  readonly minted: MintedId;
  /** Read back from the id, so that the page shows what a payer will see. */
  readonly terms: PaymentTerms;
  readonly isContract: boolean;
}

export type LinkOutcome =
  | { readonly kind: 'created'; readonly link: CreatedLink }
  | { readonly kind: 'refused'; readonly code: string }
  | { readonly kind: 'not_a_token' }
  | { readonly kind: 'unchecked' };

type AssetReading = { readonly asset: AssetInput } | { readonly problem: 'not_a_token' | 'unchecked' };

function openNetwork(
  { caip2, family }: Network,
  { rpcOverrideUrls, openReader = createReaderForFamily }: PipelineOptions,
): unknown {
  const urls = getRpcUrlsForNetwork(caip2, rpcOverrideUrls);
  return urls.length === 0 ? undefined : openReader(family, urls);
}

async function checkDestination(
  { family, networkRef }: Network,
  destination: Uint8Array,
  reader: unknown,
): Promise<DestinationCheck> {
  const unchecked: DestinationCheck = { status: 'unchecked', reason: 'reader-failed' };
  const adapter = PAY_ADAPTERS.getByFamily(family);
  if (adapter === undefined || reader === undefined) return unchecked;
  return adapter.checkDestination(destination, hexToBytes(networkRef as Hex), reader).catch(() => unchecked);
}

/** Only decides whether to show a warning, so a failed read counts as no. */
async function isEvmContract({ family }: Network, address: Uint8Array, reader: unknown): Promise<boolean> {
  if (family !== 'eip155') return false;
  try {
    return (await (reader as Eip155Reader).getCode(bytesToHex(address))).length > 0;
  } catch {
    return false;
  }
}

/** The id of a Solana payment names the program of its token, and for an unlisted one only the chain knows it. */
async function readAsset({ family }: Network, asset: LinkTerms['asset'], reader: unknown): Promise<AssetReading> {
  if (family !== 'solana' || typeof asset === 'string') return { asset };
  try {
    const standard = await readSolanaTokenStandard(asset.address, reader as SolanaReader);
    return standard === null ? { problem: 'not_a_token' } : { asset: { ...asset, standard } };
  } catch {
    return { problem: 'unchecked' };
  }
}

export async function createLink(
  { network, asset, destination, amount }: LinkTerms,
  registry: RegistryClient,
  options: PipelineOptions,
): Promise<LinkOutcome> {
  const reader = openNetwork(network, options);
  const [check, isContract, token] = await Promise.all([
    checkDestination(network, destination, reader),
    isEvmContract(network, destination, reader),
    readAsset(network, asset, reader),
  ]);
  if (check.status === 'refused') return { kind: 'refused', code: check.code };
  if (check.status === 'unchecked') return { kind: 'unchecked' };
  if ('problem' in token) return { kind: token.problem };

  const minted = await mintId(
    { network: network.caip2, asset: token.asset, ...(amount === undefined ? {} : { amount }) },
    { destination, snapshot: registry.getSnapshot() },
  );
  const reading = readPaymentTerms(minted.id);
  if (!reading.ok) throw new Error(`This page can't read the id it has just made: ${reading.stop.kind}`);
  return { kind: 'created', link: { minted, terms: reading.terms, isContract } };
}
