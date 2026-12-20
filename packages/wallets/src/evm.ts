import { encodeFunctionData, getAddress, toHex, type Address, type Hex } from 'viem';
import { createSiweMessage } from 'viem/siwe';
import type { DetectedEvmWallet, Eip1193Provider, Eip6963ProviderDetail } from './types.ts';

/**
 * Strictly transfer-only ERC-20 ABI (`D-71`: payers NEVER approve, permit, or sign off-chain allowances).
 */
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

export interface EvmPayerTransferRequest {
  readonly chainId: number;
  readonly from: Address;
  readonly depositAddress: Address;
  readonly amountAtomic: bigint;
  /** `null` for native coin; ERC-20 contract address for token transfers. */
  readonly tokenAddress: Address | null;
}

export interface BuiltEvmTransferTx {
  readonly from: Address;
  readonly to: Address;
  readonly value: Hex;
  readonly data: Hex;
}

/**
 * Builds a strictly transfer-only EVM transaction (`D-71`):
 * - Native coin: `{ to: depositAddress, value: amountAtomic, data: '0x' }`
 * - ERC-20 token: `{ to: tokenAddress, value: '0x0', data: transfer(depositAddress, amountAtomic) }`
 */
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

/**
 * Discovers browser-injected EVM wallets via EIP-6963, falling back to `window.ethereum` (`WAL-08`).
 */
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

  if (found.size === 0) {
    const legacy = (win as unknown as { ethereum?: Eip1193Provider }).ethereum;
    if (legacy !== undefined) {
      found.set('injected-ethereum', {
        family: 'eip155',
        id: 'injected-ethereum',
        name: 'Browser Wallet',
        rdns: 'injected.ethereum',
        provider: legacy,
      });
    }
  }

  return [...found.values()];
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
  return {
    address: getAddress(first),
    chainId: Number.parseInt(chainIdHex, 16),
  };
}

export async function switchOrAddEvmChain(
  provider: Eip1193Provider,
  chainId: number,
  addParams?: {
    readonly chainName: string;
    readonly nativeCurrency: { readonly name: string; readonly symbol: string; readonly decimals: number };
    readonly rpcUrls: readonly string[];
    readonly blockExplorerUrls?: readonly string[];
  },
): Promise<void> {
  const hexChainId = `0x${chainId.toString(16)}`;
  try {
    await provider.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: hexChainId }],
    });
  } catch (err: unknown) {
    const code = (err as { code?: number } | null)?.code;
    if (code === 4902 && addParams !== undefined) {
      await provider.request({
        method: 'wallet_addEthereumChain',
        params: [
          {
            chainId: hexChainId,
            chainName: addParams.chainName,
            nativeCurrency: addParams.nativeCurrency,
            rpcUrls: [...addParams.rpcUrls],
            ...(addParams.blockExplorerUrls !== undefined
              ? { blockExplorerUrls: [...addParams.blockExplorerUrls] }
              : {}),
          },
        ],
      });
      return;
    }
    throw err;
  }
}

export async function sendEvmPayerTransfer(
  provider: Eip1193Provider,
  req: EvmPayerTransferRequest,
  addChainParams?: Parameters<typeof switchOrAddEvmChain>[2],
): Promise<Hex> {
  await switchOrAddEvmChain(provider, req.chainId, addChainParams);
  const currentHex = (await provider.request({ method: 'eth_chainId' })) as string;
  const currentChain = Number.parseInt(currentHex, 16);
  if (currentChain !== req.chainId) {
    throw new Error(`Wallet network mismatch: expected chain ${String(req.chainId)}, got ${String(currentChain)}`);
  }

  const tx = buildEvmPayerTransferTx(req);
  return (await provider.request({
    method: 'eth_sendTransaction',
    params: [tx],
  })) as Hex;
}

/**
 * Sends a merchant/explorer Forward (`sweep` / `sweepMany`) transaction through a connected EVM wallet.
 * Never exposed on payer checkout routes (`D-71`).
 */
export async function sendEvmSweepTx(
  provider: Eip1193Provider,
  params: {
    readonly chainId: number;
    readonly from: Address;
    readonly to: Address;
    readonly data: Hex;
  },
): Promise<Hex> {
  await switchOrAddEvmChain(provider, params.chainId);
  return (await provider.request({
    method: 'eth_sendTransaction',
    params: [
      {
        from: getAddress(params.from),
        to: getAddress(params.to),
        value: '0x0',
        data: params.data,
      },
    ],
  })) as Hex;
}

/**
 * Builds an exact EIP-4361 SIWE message using `viem/siwe` (`AUTH-01`, `DASH-01`, `D-93`).
 */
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

/**
 * Subscribes to EIP-1193 `accountsChanged`, `chainChanged`, and `disconnect` events (`DASH-01`).
 */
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
    const parsed = typeof raw === 'string' ? Number.parseInt(raw, 16) : Number(raw);
    if (Number.isFinite(parsed)) handlers.onChainChanged(parsed);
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
