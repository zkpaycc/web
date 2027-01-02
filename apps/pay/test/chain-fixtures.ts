import fs from 'node:fs';
import path from 'node:path';
import type { Eip155Reader, SolanaAccountInfo, SolanaReader, SuiReader } from '@zkpay/core';
import { schemeConstants as evmSchemeConstants } from '@zkpay/sdk/evm';
import {
  BPF_LOADER_UPGRADEABLE_ID,
  decodeSolanaPubkeyRaw,
  schemeConstants as solanaSchemeConstants,
} from '@zkpay/sdk/solana';
import { parseSuiAddress } from '@zkpay/sdk/sui';
import { getSnapshot, type Snapshot } from '@zkpay/registry';
import { numberToBytes } from 'viem';
import { toBase64 } from './solana-logs.ts';

const SOL_MAINNET_GENESIS = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d';
export const SOL_DEVNET_GENESIS = 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG';
export const SOL_PROGRAM_ID = '7zkPay11111111111111111111111111111111111111';
export const SOL_PROGRAM_DATA_ID = 'BPFLoaderUpgradeab1e11111111111111111111112';
export const SOL_DEST = 'GthHv5Dkk15SvJVU1uPhChJDwSEQKpqkqzkgNouJQC2m';
const SUI_MAINNET_CHAIN_ID = '4btiuiMPvEENsttpZC7CZ53DruC3MAgfznDbASZ7DR6S';
export const SUI_TESTNET_CHAIN_ID = '69WiPg3DAQiwdxfncX6wYQ2siKwAe6L9BZthQea3JNMD';
/** Our contract on Sui Testnet. `fixtures/sui-publish.bcs` is the transaction that made it. */
export const SUI_PACKAGE_ID = '0xa9ece30c23be04afd72972f0defae5d5774083f3c31ca8e4f8ef14b57fb5518a';
export const SUI_ROOT_ID = '0x368129d792a527d36f5169eaed36fca6fa682cb619324773212635a7474001e4';
export const SUI_REGISTRY_ID = '0xc89e700917bfbe5b25f3893a3de88fa65e618a05680a28321efbb7d37ab527d6';
export const SUI_REGISTRY_1_ID = '0x271e6faff6850db07acd4dc484876c31da6dded7252a776d97852b8f30a567e1';
export const SUI_DEST = '0x000000000000000000000000000000000000000000000000000000000000000d';

export function suiRegistryBcs(registryId: string, rootId: string, index: bigint): Uint8Array {
  const bytes = new Uint8Array(72);
  bytes.set(parseSuiAddress(registryId), 0);
  bytes.set(parseSuiAddress(rootId), 32);
  new DataView(bytes.buffer).setBigUint64(64, index, true);
  return bytes;
}

const MAINNET_ANCHORS = [
  { caip2: 'eip155:1', scheme: 'eip155/1', anchor: evmSchemeConstants().factory, treasury: evmSchemeConstants().treasury },
  { caip2: 'eip155:56', scheme: 'eip155/1', anchor: evmSchemeConstants().factory, treasury: evmSchemeConstants().treasury },
  { caip2: 'eip155:8453', scheme: 'eip155/1', anchor: evmSchemeConstants().factory, treasury: evmSchemeConstants().treasury },
  {
    caip2: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp',
    scheme: 'solana/1',
    anchor: SOL_PROGRAM_ID,
    treasury: solanaSchemeConstants().treasury,
  },
  {
    caip2: 'sui:mainnet',
    scheme: 'sui/1',
    anchor: SUI_REGISTRY_ID,
    packageId: SUI_PACKAGE_ID,
    rootId: SUI_ROOT_ID,
    registries: [SUI_REGISTRY_ID] as [string],
  },
] as const;

export function buildActiveSnapshot(): Snapshot {
  const snapshot = structuredClone(getSnapshot());
  const isActivated = (caip2: string, scheme: string): boolean =>
    MAINNET_ANCHORS.some((a) => a.caip2 === caip2 && a.scheme === scheme);
  snapshot.schemeDeployments = [
    ...snapshot.schemeDeployments.filter((d) => !isActivated(d.caip2, d.scheme)),
    ...MAINNET_ANCHORS.map((a) => ({ ...a, status: 'active' as const, deployTx: '0x0', deployBlock: 1 })),
  ];
  return snapshot;
}

export interface Eip155ReaderOptions {
  readonly deposit?: string;
  readonly balance?: bigint;
}

export function createEip155FixtureReader({ deposit, balance = 0n }: Eip155ReaderOptions = {}): Eip155Reader {
  const { factory } = evmSchemeConstants();
  const isFactory = (address: string): boolean =>
    deposit !== undefined && address.toLowerCase() === factory.toLowerCase();
  const word = (value: bigint): Uint8Array => numberToBytes(value, { size: 32 });
  return {
    getCode: (address) => Promise.resolve(isFactory(address) ? Uint8Array.of(0x60) : new Uint8Array(0)),
    getBalance: () => Promise.resolve(balance),
    call: ({ to, stateOverride }) => {
      const isRecipientTest = stateOverride !== undefined;
      if (isRecipientTest) return Promise.resolve(Uint8Array.of(1));
      return Promise.resolve(word(deposit !== undefined && isFactory(to) ? BigInt(deposit) : balance));
    },
  };
}

const noAnswer = (): Promise<never> => Promise.reject(new TypeError('Failed to fetch'));

export const SILENT_READER: Eip155Reader & SolanaReader & SuiReader = {
  call: noAnswer,
  chainIdentifier: noAnswer,
  getAccountInfo: noAnswer,
  getBalance: noAnswer,
  getCode: noAnswer,
  getGenesisHash: noAnswer,
  getObject: noAnswer,
  getPublishTransaction: noAnswer,
  getSignaturesForAddress: noAnswer,
  getTokenAccountBalance: noAnswer,
  listCoins: noAnswer,
};

export function slowNetwork(prepared: object): { readonly reader: object; readonly answer: () => void } {
  const { promise, resolve } = Promise.withResolvers<undefined>();
  return {
    reader: new Proxy(prepared, {
      get: (target, name) => {
        const method = Reflect.get(target, name) as unknown;
        if (typeof method !== 'function') return method;
        return (...args: unknown[]) => promise.then(() => Reflect.apply(method, target, args) as unknown);
      },
    }),
    answer: () => {
      resolve(undefined);
    },
  };
}

export function brokenNetwork(repaired: object): { readonly reader: object; readonly repair: () => void } {
  let current: object = SILENT_READER;
  return {
    reader: new Proxy({}, { get: (_target, method) => Reflect.get(current, method) as unknown }),
    repair: () => {
      current = repaired;
    },
  };
}

export function withLastByteChanged(bytes: Uint8Array): Uint8Array {
  const changed = bytes.slice();
  changed[changed.length - 1] = (changed.at(-1) ?? 0) ^ 1;
  return changed;
}

export function publishedSolanaElf(): Uint8Array {
  return Uint8Array.from(fs.readFileSync(path.resolve(import.meta.dirname, 'fixtures/zkpay.so')));
}

export interface SolanaProgramOptions {
  readonly programId?: string;
  readonly elf?: Uint8Array;
  readonly upgradeable?: boolean;
}

export function solanaProgramAccounts({
  programId = SOL_PROGRAM_ID,
  elf = publishedSolanaElf(),
  upgradeable = false,
}: SolanaProgramOptions = {}): ReadonlyMap<string, SolanaAccountInfo> {
  const program = new Uint8Array(36);
  new DataView(program.buffer).setUint32(0, 2, true);
  program.set(decodeSolanaPubkeyRaw(SOL_PROGRAM_DATA_ID), 4);

  const programData = new Uint8Array(45 + elf.length);
  const header = new DataView(programData.buffer);
  header.setUint32(0, 3, true);
  header.setBigUint64(4, 123_456_789n, true);
  programData[12] = upgradeable ? 1 : 0;
  programData.set(elf, 45);

  return new Map([
    [programId, { lamports: 1_000_000n, owner: BPF_LOADER_UPGRADEABLE_ID, executable: true, data: program }],
    [
      SOL_PROGRAM_DATA_ID,
      { lamports: 10_000_000n, owner: BPF_LOADER_UPGRADEABLE_ID, executable: false, data: programData },
    ],
  ]);
}

export interface SolanaReaderOptions extends SolanaProgramOptions {
  readonly genesisHash?: string;
  readonly getOtherAccount?: (address: string) => SolanaAccountInfo | null;
}

export function createSolanaFixtureReader({
  genesisHash = SOL_MAINNET_GENESIS,
  getOtherAccount = () => null,
  ...program
}: SolanaReaderOptions = {}): SolanaReader {
  const accounts = solanaProgramAccounts(program);
  return {
    getGenesisHash: () => Promise.resolve(genesisHash),
    getAccountInfo: (address) => Promise.resolve(accounts.get(address) ?? getOtherAccount(address)),
    getBalance: () => Promise.resolve(0n),
    getTokenAccountBalance: () => Promise.resolve(null),
    getSignaturesForAddress: () => Promise.resolve([]),
  };
}

export function suiPublish(): Uint8Array {
  return Uint8Array.from(fs.readFileSync(path.resolve(import.meta.dirname, 'fixtures/sui-publish.bcs')));
}

export interface SuiReaderOptions {
  readonly chainIdentifier?: string;
  readonly registryId?: string;
  readonly registryIndex?: bigint;
  readonly rootId?: string;
  readonly packageId?: string;
  readonly publish?: Uint8Array;
  readonly registries?: Readonly<Record<string, { readonly index: bigint; readonly rootId?: string; readonly bcs?: Uint8Array }>>;
}

export function createSuiFixtureReader({
  chainIdentifier = SUI_MAINNET_CHAIN_ID,
  registryId = SUI_REGISTRY_ID,
  registryIndex = 0n,
  rootId = SUI_ROOT_ID,
  packageId = SUI_PACKAGE_ID,
  publish = suiPublish(),
  registries,
}: SuiReaderOptions = {}): SuiReader {
  const knownRegistries = new Map<string, { readonly index: bigint; readonly rootId: string; readonly bcs?: Uint8Array }>([
    [registryId.toLowerCase(), { index: registryIndex, rootId }],
    ...(registryId.toLowerCase() === SUI_REGISTRY_ID
      ? [[SUI_REGISTRY_1_ID.toLowerCase(), { index: 1n, rootId }] as const]
      : []),
    ...Object.entries(registries ?? {}).map(
      ([id, entry]) =>
        [id.toLowerCase(), { index: entry.index, rootId: entry.rootId ?? rootId, ...(entry.bcs === undefined ? {} : { bcs: entry.bcs }) }] as const,
    ),
  ]);
  return {
    chainIdentifier: () => Promise.resolve(chainIdentifier),
    getObject: (id) => {
      const normalized = id.toLowerCase();
      const entry = knownRegistries.get(normalized);
      if (entry === undefined) return Promise.resolve(null);
      return Promise.resolve({
        objectId: normalized,
        type: `${packageId}::deposit::Registry`,
        content: {
          ownerType: 'Shared',
          bcs: entry.bcs ?? suiRegistryBcs(normalized, entry.rootId, entry.index),
        },
      });
    },
    getPublishTransaction: () => Promise.resolve(publish),
    getBalance: () =>
      Promise.resolve({ totalBalance: 0n, coinObjectsBalance: 0n, addressBalance: 0n }),
    listCoins: () => Promise.resolve([]),
  };
}

const CANCELLED_FOR_BUSY_CONTRACT = {
  effects: {
    status: 'FAILURE',
    effectsJson: {
      status: { success: false, error: { kind: 'EXECUTION_CANCELED_DUE_TO_CONSENSUS_OBJECT_CONGESTION' } },
    },
  },
};

export interface SuiGraphqlOptions {
  readonly chainIdentifier?: string;
  readonly registryId?: string;
  readonly registryIndex?: bigint;
  readonly rootId?: string;
  readonly packageId?: string;
  readonly publish?: Uint8Array;
  readonly publishTransactionPruned?: boolean;
  readonly isContractBusy?: boolean;
  readonly balance?: bigint;
  readonly sweptEvents?: readonly { readonly type: string; readonly bcs: string }[];
}

export const SUI_COIN_ID = `0x${'c'.repeat(64)}`;

function suiCoinBcs(objectId: string, balance: bigint): Uint8Array {
  const bytes = new Uint8Array(40);
  bytes.set(parseSuiAddress(objectId), 0);
  new DataView(bytes.buffer).setBigUint64(32, balance, true);
  return bytes;
}

export function suiGraphqlData(
  requestBody: string,
  {
    chainIdentifier = SUI_MAINNET_CHAIN_ID,
    registryId = SUI_REGISTRY_ID,
    registryIndex = 0n,
    rootId = SUI_ROOT_ID,
    packageId = SUI_PACKAGE_ID,
    publish = suiPublish(),
    publishTransactionPruned = false,
    isContractBusy = false,
    balance = 0n,
    sweptEvents = [],
  }: SuiGraphqlOptions = {},
): unknown {
  if (requestBody.includes('chainIdentifier')) {
    return { chainIdentifier };
  }
  if (requestBody.includes('events(filter:')) {
    return {
      events: {
        pageInfo: { hasNextPage: false, endCursor: null },
        edges: sweptEvents.map(({ type, bcs }) => ({ node: { contents: { type: { repr: type }, bcs } } })),
      },
    };
  }
  if (requestBody.includes('transaction(digest')) {
    return { transaction: isContractBusy ? CANCELLED_FOR_BUSY_CONTRACT : null };
  }
  if (requestBody.includes('previousTransaction')) {
    return {
      object: { previousTransaction: publishTransactionPruned ? null : { transactionBcs: toBase64(publish) } },
    };
  }
  if (requestBody.includes('asMoveObject')) {
    const lower = requestBody.toLowerCase();
    const matched = lower.includes(registryId.toLowerCase())
      ? { id: registryId, index: registryIndex }
      : registryId.toLowerCase() === SUI_REGISTRY_ID && lower.includes(SUI_REGISTRY_1_ID.toLowerCase())
        ? { id: SUI_REGISTRY_1_ID, index: 1n }
        : undefined;
    return {
      object: matched
        ? {
            address: matched.id,
            version: 1,
            digest: '11111111111111111111111111111111',
            owner: { __typename: 'Shared' },
            asMoveObject: {
              contents: {
                type: { repr: `${packageId}::deposit::Registry` },
                bcs: toBase64(suiRegistryBcs(matched.id, rootId, matched.index)),
              },
            },
          }
        : null,
    };
  }
  const reportedAmount = requestBody.includes(SUI_DEST) && balance === 0n ? 100_000_000n : balance;
  const reportedBalance = String(reportedAmount);
  return {
    address: {
      balance: { totalBalance: reportedBalance, coinBalance: reportedBalance, addressBalance: '0' },
      objects: {
        pageInfo: { hasNextPage: false, endCursor: null },
        nodes:
          requestBody.includes('objects(filter:') && reportedAmount > 0n
            ? [
                {
                  address: SUI_COIN_ID,
                  version: 1,
                  digest: '22222222222222222222222222222222',
                  owner: { __typename: 'AddressOwner' },
                  contents: {
                    json: { balance: reportedBalance },
                    bcs: toBase64(suiCoinBcs(SUI_COIN_ID, reportedAmount)),
                  },
                },
              ]
            : [],
      },
    },
  };
}

export function suiNode(optionsFor: (url: string) => SuiGraphqlOptions): typeof fetch {
  return (url, init) =>
    Promise.resolve(Response.json({ data: suiGraphqlData(init?.body as string, optionsFor(url as string)) }));
}
