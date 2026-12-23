import { encodeFunctionData, getAddress, toHex, type Address, type Hex } from 'viem';
import { createSiweMessage } from 'viem/siwe';
import type { DetectedEvmWallet, Eip1193Provider, Eip6963ProviderDetail } from './types.ts';

const ERC20_TRANSFER_ONLY_ABI = [
  {
    type: 'function',
    name: 'transfer',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'to', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    outputs: [{ name: '', type: 'bool' }],
  },
] as const;

export const ERC20_TRANSFER_SELECTOR = '0xa9059cbb' as const;

const CHAIN_SYNC_TIMEOUT_MS = 2_500;
const CHAIN_SYNC_POLL_MS = 100;

export interface EvmAddChainParams {
  readonly chainName: string;
  readonly nativeCurrency: {
    readonly name: string;
    readonly symbol: string;
    readonly decimals: number;
  };
  readonly rpcUrls: readonly string[];
  readonly blockExplorerUrls?: readonly string[];
}

export interface EvmPayerTransferRequest {
  readonly chainId: number;
  readonly from: Address;
  readonly depositAddress: Address;
  readonly amountAtomic: bigint;
  readonly tokenAddress: Address | null;
}

export interface BuiltEvmTransferTx {
  readonly from: Address;
  readonly to: Address;
  readonly value: Hex;
  readonly data: Hex;
}

export class EvmNetworkMismatchError extends Error {
  readonly expectedChainId: number;
  readonly actualChainId: number | null;

  constructor(expectedChainId: number, actualChainId: number | null) {
    super(
      actualChainId === null
        ? `Wallet did not switch to chain ${String(expectedChainId)}. Switch networks in your wallet and try again.`
        : `Wallet is on chain ${String(actualChainId)}, expected chain ${String(expectedChainId)}. Switch networks in your wallet and try again.`,
    );
    this.name = 'EvmNetworkMismatchError';
    this.expectedChainId = expectedChainId;
    this.actualChainId = actualChainId;
  }
}

export function buildEvmPayerTransferTx(req: EvmPayerTransferRequest): BuiltEvmTransferTx {
  if (req.amountAtomic <= 0n) {
    throw new RangeError('Transfer amount must be positive');
  }
  const from = getAddress(req.from);
  const deposit = getAddress(req.depositAddress);

  if (req.tokenAddress === null) {
    return {
      from,
      to: deposit,
      value: toHex(req.amountAtomic),
      data: '0x',
    };
  }

  const token = getAddress(req.tokenAddress);
  const data = encodeFunctionData({
    abi: ERC20_TRANSFER_ONLY_ABI,
    functionName: 'transfer',
    args: [deposit, req.amountAtomic],
  });
  return {
    from,
    to: token,
    value: '0x0',
    data,
  };
}

function parseChainIdValue(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isInteger(raw) && raw > 0) {
    return raw;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (/^0x[0-9a-f]+$/i.test(trimmed)) {
      const parsed = Number.parseInt(trimmed, 16);
      return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
    }
    if (/^\d+$/.test(trimmed)) {
      const parsed = Number.parseInt(trimmed, 10);
      return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
    }
  }
  return null;
}

function isUnrecognizedChainError(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const e = err as {
    code?: unknown;
    data?: { originalError?: { code?: unknown } };
    cause?: { code?: unknown };
  };
  return (
    e.code === 4902 ||
    e.data?.originalError?.code === 4902 ||
    e.cause?.code === 4902
  );
}

function collectInjectedFallback(
  win: Window,
  found: Map<string, DetectedEvmWallet>,
): void {
  if (found.size > 0) return;
  const legacy = (win as unknown as { ethereum?: Eip1193Provider & { isMetaMask?: boolean } }).ethereum;
  if (legacy !== undefined) {
    found.set('injected-ethereum', {
      family: 'eip155',
      id: 'injected-ethereum',
      name: legacy.isMetaMask === true ? 'MetaMask' : 'Browser Wallet',
      rdns: legacy.isMetaMask === true ? 'io.metamask' : 'injected.ethereum',
      provider: legacy,
    });
  }
}

export function discoverEip6963Wallets(
  win: Window | undefined = typeof window !== 'undefined' ? window : undefined,
): DetectedEvmWallet[] {
  if (win === undefined) return [];
  const found = new Map<string, DetectedEvmWallet>();

  const onAnnounce = (ev: Event): void => {
    const detail = (ev as CustomEvent<Partial<Eip6963ProviderDetail> | undefined>).detail;
    if (detail?.info === undefined || detail.provider === undefined) return;
    found.set(detail.info.uuid, {
      family: 'eip155',
      id: detail.info.uuid,
      name: detail.info.name,
      rdns: detail.info.rdns,
      ...(detail.info.icon.length > 0 ? { icon: detail.info.icon } : {}),
      provider: detail.provider,
    });
  };

  win.addEventListener('eip6963:announceProvider', onAnnounce);
  win.dispatchEvent(new Event('eip6963:requestProvider'));
  win.removeEventListener('eip6963:announceProvider', onAnnounce);

  collectInjectedFallback(win, found);
  return [...found.values()];
}

export function subscribeEip6963Wallets(
  onWallets: (wallets: readonly DetectedEvmWallet[]) => void,
  win: Window | undefined = typeof window !== 'undefined' ? window : undefined,
): () => void {
  if (win === undefined) return () => {};
  const found = new Map<string, DetectedEvmWallet>();

  const emit = (): void => {
    const snapshot = new Map(found);
    collectInjectedFallback(win, snapshot);
    onWallets([...snapshot.values()]);
  };

  const onAnnounce = (ev: Event): void => {
    const detail = (ev as CustomEvent<Partial<Eip6963ProviderDetail> | undefined>).detail;
    if (detail?.info === undefined || detail.provider === undefined) return;
    found.set(detail.info.uuid, {
      family: 'eip155',
      id: detail.info.uuid,
      name: detail.info.name,
      rdns: detail.info.rdns,
      ...(detail.info.icon.length > 0 ? { icon: detail.info.icon } : {}),
      provider: detail.provider,
    });
    emit();
  };

  win.addEventListener('eip6963:announceProvider', onAnnounce);
  win.dispatchEvent(new Event('eip6963:requestProvider'));
  emit();

  return () => {
    win.removeEventListener('eip6963:announceProvider', onAnnounce);
  };
}

export async function readVerifiedEvmChainId(provider: Eip1193Provider): Promise<number | null> {
  const rawChainId = await provider.request({ method: 'eth_chainId' });
  const chainId = parseChainIdValue(rawChainId);
  if (chainId === null) return null;

  try {
    const rawNetVersion = await provider.request({ method: 'net_version' });
    const netVersion = parseChainIdValue(rawNetVersion);
    if (netVersion !== null && netVersion !== chainId) {
      return null;
    }
  } catch {
    // Some EIP-1193 providers omit legacy net_version
  }

  return chainId;
}

export async function getConnectedEvmWallet(provider: Eip1193Provider): Promise<{
  readonly address: Address;
  readonly chainId: number;
} | null> {
  try {
    const raw = await provider.request({ method: 'eth_accounts' });
    const accounts: readonly string[] = Array.isArray(raw)
      ? raw.filter((item): item is string => typeof item === 'string')
      : [];
    const first = accounts[0];
    if (first === undefined) return null;
    const chainId = await readVerifiedEvmChainId(provider);
    if (chainId === null) return null;
    return {
      address: getAddress(first),
      chainId,
    };
  } catch {
    return null;
  }
}

export async function connectEvmWallet(provider: Eip1193Provider): Promise<{
  readonly address: Address;
  readonly chainId: number;
}> {
  const accounts = (await provider.request({ method: 'eth_requestAccounts' })) as readonly string[];
  const first = accounts[0];
  if (first === undefined) {
    throw new Error('Wallet returned no accounts');
  }
  const chainIdHex = (await provider.request({ method: 'eth_chainId' })) as string;
  const parsed = parseChainIdValue(chainIdHex);
  if (parsed === null) {
    throw new Error('Wallet returned an invalid chain ID');
  }
  return {
    address: getAddress(first),
    chainId: parsed,
  };
}

async function waitForChainSync(
  provider: Eip1193Provider,
  targetChainId: number,
  timeoutMs: number,
): Promise<number | null> {
  const immediate = await readVerifiedEvmChainId(provider);
  if (immediate === targetChainId) return targetChainId;

  const deadline = Date.now() + timeoutMs;
  let lastSeen = immediate;

  while (Date.now() < deadline) {
    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        cleanup();
        resolve();
      }, CHAIN_SYNC_POLL_MS);

      const onChain = (raw: unknown): void => {
        if (parseChainIdValue(raw) === targetChainId) {
          cleanup();
          resolve();
        }
      };

      const cleanup = (): void => {
        clearTimeout(timer);
        provider.removeListener?.('chainChanged', onChain);
      };

      provider.on?.('chainChanged', onChain);
    });

    lastSeen = await readVerifiedEvmChainId(provider);
    if (lastSeen === targetChainId) return targetChainId;
  }

  return lastSeen;
}

export async function switchOrAddEvmChain(
  provider: Eip1193Provider,
  chainId: number,
  addParams?: EvmAddChainParams,
  options?: { readonly syncTimeoutMs?: number },
): Promise<void> {
  const already = await readVerifiedEvmChainId(provider);
  if (already === chainId) return;

  const hexChainId = `0x${chainId.toString(16)}`;
  try {
    await provider.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: hexChainId }],
    });
  } catch (err: unknown) {
    if (isUnrecognizedChainError(err) && addParams !== undefined && addParams.rpcUrls.length > 0) {
      await provider.request({
        method: 'wallet_addEthereumChain',
        params: [
          {
            chainId: hexChainId,
            chainName: addParams.chainName,
            nativeCurrency: addParams.nativeCurrency,
            rpcUrls: [...addParams.rpcUrls],
            ...(addParams.blockExplorerUrls !== undefined && addParams.blockExplorerUrls.length > 0
              ? { blockExplorerUrls: [...addParams.blockExplorerUrls] }
              : {}),
          },
        ],
      });
    } else {
      throw err;
    }
  }

  const synced = await waitForChainSync(
    provider,
    chainId,
    options?.syncTimeoutMs ?? CHAIN_SYNC_TIMEOUT_MS,
  );
  if (synced !== chainId) {
    throw new EvmNetworkMismatchError(chainId, synced);
  }
}

async function ensureAuthorizedSenderOnChain(
  provider: Eip1193Provider,
  expectedFrom: Address,
  expectedChainId: number,
): Promise<Address> {
  const rawExisting = await provider.request({ method: 'eth_accounts' });
  const existing: readonly string[] = Array.isArray(rawExisting)
    ? rawExisting.filter((item): item is string => typeof item === 'string')
    : [];
  const normalizedTarget = expectedFrom.toLowerCase();
  if (existing.some((a) => a.toLowerCase() === normalizedTarget)) {
    return expectedFrom;
  }

  const requested = (await provider.request({ method: 'eth_requestAccounts' })) as readonly string[];
  const authorized = requested[0];
  if (authorized === undefined) {
    throw new Error('Wallet returned no authorized accounts after switching networks');
  }

  const chainAfter = await readVerifiedEvmChainId(provider);
  if (chainAfter !== expectedChainId) {
    throw new EvmNetworkMismatchError(expectedChainId, chainAfter);
  }
  return getAddress(authorized);
}

export async function sendEvmPayerTransfer(
  provider: Eip1193Provider,
  req: EvmPayerTransferRequest,
  addChainParams?: EvmAddChainParams,
): Promise<Hex> {
  await switchOrAddEvmChain(provider, req.chainId, addChainParams);

  const verifiedChain = await readVerifiedEvmChainId(provider);
  if (verifiedChain !== req.chainId) {
    throw new EvmNetworkMismatchError(req.chainId, verifiedChain);
  }

  const sender = await ensureAuthorizedSenderOnChain(provider, req.from, req.chainId);
  const tx = buildEvmPayerTransferTx({ ...req, from: sender });
  return (await provider.request({
    method: 'eth_sendTransaction',
    params: [tx],
  })) as Hex;
}

export async function sendEvmSweepTx(
  provider: Eip1193Provider,
  params: {
    readonly chainId: number;
    readonly from: Address;
    readonly to: Address;
    readonly data: Hex;
  },
  addChainParams?: EvmAddChainParams,
): Promise<Hex> {
  await switchOrAddEvmChain(provider, params.chainId, addChainParams);
  const verifiedChain = await readVerifiedEvmChainId(provider);
  if (verifiedChain !== params.chainId) {
    throw new EvmNetworkMismatchError(params.chainId, verifiedChain);
  }

  const sender = await ensureAuthorizedSenderOnChain(provider, params.from, params.chainId);
  return (await provider.request({
    method: 'eth_sendTransaction',
    params: [
      {
        from: sender,
        to: getAddress(params.to),
        value: '0x0',
        data: params.data,
      },
    ],
  })) as Hex;
}

export function buildEvmSiweMessage(params: {
  readonly domain: string;
  readonly address: Address;
  readonly uri: string;
  readonly chainId: number;
  readonly nonce: string;
  readonly scheme?: string;
  readonly issuedAt?: Date;
  readonly statement?: string;
}): string {
  const scheme =
    params.scheme ??
    (() => {
      try {
        return new URL(params.uri).protocol.replace(/:$/, '');
      } catch {
        return 'https';
      }
    })();
  return createSiweMessage({
    address: getAddress(params.address),
    chainId: params.chainId,
    domain: params.domain,
    nonce: params.nonce,
    scheme,
    uri: params.uri,
    version: '1',
    issuedAt: params.issuedAt ?? new Date(),
    ...(params.statement !== undefined ? { statement: params.statement } : {}),
  });
}

export async function signEvmPersonalMessage(
  provider: Eip1193Provider,
  address: Address,
  message: string,
): Promise<Hex> {
  return (await provider.request({
    method: 'personal_sign',
    params: [message, getAddress(address)],
  })) as Hex;
}

export function watchEvmWalletEvents(
  provider: Eip1193Provider,
  handlers: {
    readonly onAccountsChanged: (accounts: readonly string[]) => void;
    readonly onChainChanged: (chainId: number) => void;
    readonly onDisconnect: () => void;
  },
): () => void {
  if (typeof provider.on !== 'function' || typeof provider.removeListener !== 'function') {
    return () => {};
  }
  const onAcc = (raw: unknown): void => {
    handlers.onAccountsChanged(Array.isArray(raw) ? raw.map(String) : []);
  };
  const onChain = (raw: unknown): void => {
    const parsed = parseChainIdValue(raw);
    if (parsed !== null) handlers.onChainChanged(parsed);
  };
  const onDisc = (): void => {
    handlers.onDisconnect();
  };

  provider.on('accountsChanged', onAcc);
  provider.on('chainChanged', onChain);
  provider.on('disconnect', onDisc);

  return () => {
    provider.removeListener?.('accountsChanged', onAcc);
    provider.removeListener?.('chainChanged', onChain);
    provider.removeListener?.('disconnect', onDisc);
  };
}
