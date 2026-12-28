import type { AnyFamilyAdapter } from '@zkpay/core';
import { isOpen, type Asset, type Network, type RegistryClient } from '@zkpay/registry';
import { suggestedAmount } from '@zkpay/ui/lib/suggested-amount';
import { suggestedFirst } from '@zkpay/ui/lib/suggested-networks';
import type { Language } from '../language.tsx';
import type { Coin } from '../money.ts';
import { PAY_ADAPTERS } from '../registry.ts';
import { readTypedAmount } from '../typed-amount.ts';

export const OTHER_TOKEN = 'other';

const MAX_DECIMALS = 18;

export interface LinkDraft {
  readonly network: string;
  /** A CAIP-19 name from the registry, or `OTHER_TOKEN`. */
  readonly asset: string;
  readonly tokenAddress: string;
  readonly tokenDecimals: string;
  readonly address: string;
  readonly amount: string | undefined;
}

export type LinkField = 'tokenAddress' | 'tokenDecimals' | 'address' | 'amount';

export interface UnlistedToken {
  readonly address: string;
  readonly decimals: number;
}

export interface LinkTerms {
  readonly network: Network;
  /** A CAIP-19 name from the registry, or a token that it does not list. */
  readonly asset: string | UnlistedToken;
  readonly destination: Uint8Array;
  readonly amount: bigint | undefined;
}

export interface DraftReading {
  readonly network: Network;
  readonly amountText: string;
  readonly amount: bigint | undefined;
  readonly coin: Coin | undefined;
  readonly problems: Readonly<Record<LinkField, string | undefined>>;
  readonly terms: LinkTerms | undefined;
}

interface NetworkChoices {
  readonly open: readonly Network[];
  readonly closed: readonly Network[];
}

export function networkChoices(registry: RegistryClient): NetworkChoices {
  const open = new Set(registry.listNetworks({ deployment: isOpen }).map(({ caip2 }) => caip2));
  const supported = registry.listNetworks().filter(({ family }) => PAY_ADAPTERS.has(family));
  return {
    open: supported.filter(({ caip2 }) => open.has(caip2)),
    closed: supported.filter(({ caip2 }) => !open.has(caip2)),
  };
}

export function assetsOn(registry: RegistryClient, network: string): readonly Asset[] {
  return registry.getSnapshot().assets.filter((asset) => asset.network === network);
}

function firstAsset(assets: readonly Asset[]): string {
  return (assets.find(({ symbol }) => symbol === 'USDC') ?? assets[0])?.id ?? OTHER_TOKEN;
}

export function newDraft(registry: RegistryClient): LinkDraft {
  const [network] = suggestedFirst(networkChoices(registry).open);
  if (network === undefined) throw new Error('The registry has no open network');
  return {
    network: network.caip2,
    asset: firstAsset(assetsOn(registry, network.caip2)),
    tokenAddress: '',
    tokenDecimals: '6',
    address: '',
    amount: undefined,
  };
}

export function onNetwork(registry: RegistryClient, draft: LinkDraft, network: string): LinkDraft {
  return { ...draft, network, asset: firstAsset(assetsOn(registry, network)) };
}

function normalizeTokenAddress(family: string, raw: string): string {
  const trimmed = raw.trim();
  return family === 'sui' ? trimmed.replaceAll(/%3a/gi, ':') : trimmed;
}

function listedAsset(
  { network, asset, tokenAddress }: LinkDraft,
  registry: RegistryClient,
  family: string,
): Asset | undefined {
  if (asset !== OTHER_TOKEN) return registry.getAsset(asset);
  const typed = normalizeTokenAddress(family, tokenAddress).toLowerCase();
  return assetsOn(registry, network).find(({ contract }) => {
    if (contract === null) return false;
    return normalizeTokenAddress(family, contract).toLowerCase() === typed;
  });
}

function canBeToken(address: string, adapter: AnyFamilyAdapter): boolean {
  return Object.keys(adapter.tokenStandards).some(
    (standard) => tryRead(() => adapter.encodeToken(address, standard)) !== undefined,
  );
}

function readDecimals(typed: string): number | undefined {
  const decimals = /^\d{1,2}$/.test(typed.trim()) ? Number(typed) : undefined;
  return decimals !== undefined && decimals <= MAX_DECIMALS ? decimals : undefined;
}

function tryRead<Value>(read: () => Value): Value | undefined {
  try {
    return read();
  } catch {
    return undefined;
  }
}

export function readDraft(draft: LinkDraft, registry: RegistryClient, language: Language): DraftReading {
  const { create: text } = language.text;
  const network = registry.getNetwork(draft.network);
  const adapter = network && PAY_ADAPTERS.getByFamily(network.family);
  if (network === undefined || adapter === undefined) throw new Error(`Unknown network ${draft.network}`);

  const listed = listedAsset(draft, registry, network.family);
  const decimals = listed?.decimals ?? readDecimals(draft.tokenDecimals);
  const coin = decimals === undefined
    ? undefined
    : { symbol: listed?.symbol, decimals, isNative: listed?.standard === 'native' };
  const token = { address: normalizeTokenAddress(network.family, draft.tokenAddress), decimals: decimals ?? 0 };
  const isToken = listed !== undefined || canBeToken(token.address, adapter);

  const typedAddress = draft.address.trim();
  const destination = tryRead(() => adapter.parseAddress(typedAddress));
  const amountText = draft.amount ?? suggestedAmount(coin?.symbol);
  const { amount, problem: amountProblem } = coin === undefined ? {} : readTypedAmount(amountText, coin, {}, language);

  const addressProblem = typedAddress === '' ? text.addressMissing : text.addressInvalid(network.name);
  const problems = {
    tokenAddress: isToken ? undefined : text.tokenInvalid,
    tokenDecimals: coin === undefined ? text.decimalsInvalid : undefined,
    address: destination === undefined ? addressProblem : undefined,
    amount: amountProblem,
  };
  const hasProblem = Object.values(problems).some((problem) => problem !== undefined);
  return {
    network,
    amountText,
    amount,
    coin,
    problems,
    terms:
      destination === undefined || hasProblem
        ? undefined
        : { network, asset: listed?.id ?? token, destination, amount },
  };
}
