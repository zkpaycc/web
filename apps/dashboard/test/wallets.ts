import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import {
  createKeyPairFromPrivateKeyBytes,
  getAddressFromPublicKey,
  signBytes,
} from '@solana/kit';
import type { Eip1193Provider, WalletStandardAccount, WalletStandardWallet } from '@zkpay/wallets';
import { numberToHex, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';

export interface SentTransaction {
  readonly from: string;
  readonly to: string;
  readonly value?: string;
  readonly data?: string;
}

export class EvmTestWallet implements Eip1193Provider {
  readonly signed: string[] = [];
  readonly sent: SentTransaction[] = [];
  isDeclining = false;
  /** Transactions are sent, but the page never hears of it. */
  isSilent = false;
  chainId = 84532;
  /** Leaves it to the user to change the network in the wallet. */
  isStayingOnNetwork = false;
  /** Every network, unless a test says which ones the wallet has. */
  knownChains: readonly number[] | undefined;
  /** What the wallet does as soon as it is on another network. */
  onSwitched: () => void = () => undefined;
  /** What the page said about the networks that it added. */
  readonly added: unknown[] = [];
  #account: ReturnType<typeof privateKeyToAccount>;
  readonly #listeners = new Map<string, Set<(...args: unknown[]) => void>>();

  constructor(privateKey: Hex) {
    this.#account = privateKeyToAccount(privateKey);
  }

  get address(): string {
    return this.#account.address;
  }

  chooseAccount(privateKey: Hex): void {
    this.#account = privateKeyToAccount(privateKey);
  }

  async request({ method, params }: Parameters<Eip1193Provider['request']>[0]): Promise<unknown> {
    const [first] = (params ?? []) as readonly unknown[];
    switch (method) {
      case 'eth_requestAccounts':
      case 'eth_accounts':
        return [this.address.toLowerCase()];
      case 'eth_chainId':
        return numberToHex(this.chainId);
      case 'net_version':
        return String(this.chainId);
      case 'wallet_switchEthereumChain': {
        const chainId = chainIdIn(first);
        if (this.knownChains?.includes(chainId) === false) {
          throw Object.assign(new Error('Unrecognized chain ID.'), { code: 4902 });
        }
        this.#throwIfDeclining();
        if (this.isStayingOnNetwork) {
          throw Object.assign(new Error('Unsupported method.'), { code: 4200 });
        }
        this.chainId = chainId;
        this.onSwitched();
        return null;
      }
      case 'wallet_addEthereumChain':
        this.added.push(first);
        this.chainId = chainIdIn(first);
        return null;
      case 'personal_sign': {
        this.#throwIfDeclining();
        const message = first as string;
        this.signed.push(message);
        return this.#account.signMessage({ message });
      }
      case 'eth_sendTransaction':
        this.#throwIfDeclining();
        this.sent.push(first as SentTransaction);
        if (this.isSilent) return new Promise(() => undefined);
        return numberToHex(this.sent.length, { size: 32 });
      default:
        throw new Error(`The test wallet does not know ${method}`);
    }
  }

  signInAdvance(message: string): Promise<Hex> {
    return this.#account.signMessage({ message });
  }

  on(event: string, listener: (...args: unknown[]) => void): void {
    const listeners = this.#listeners.get(event) ?? new Set();
    this.#listeners.set(event, listeners.add(listener));
  }

  removeListener(event: string, listener: (...args: unknown[]) => void): void {
    this.#listeners.get(event)?.delete(listener);
  }

  emit(event: string, value: unknown): void {
    for (const listener of this.#listeners.get(event) ?? []) listener(value);
  }

  #throwIfDeclining(): void {
    if (this.isDeclining) {
      throw Object.assign(new Error('User rejected the request.'), { code: 4001 });
    }
  }
}

function chainIdIn(param: unknown): number {
  return Number((param as { readonly chainId: string }).chainId);
}

export function announceEvmWallet(
  provider: Eip1193Provider,
  { name = 'Test Wallet', rdns = 'cc.zkpay.test' } = {},
): () => void {
  const detail = { info: { uuid: crypto.randomUUID(), name, rdns, icon: '' }, provider };
  const announce = (): void => {
    window.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail }));
  };
  window.addEventListener('eip6963:requestProvider', announce);
  return () => {
    window.removeEventListener('eip6963:requestProvider', announce);
  };
}

export async function solanaTestWallet(seed: Uint8Array): Promise<WalletStandardWallet> {
  const { privateKey, publicKey } = await createKeyPairFromPrivateKeyBytes(seed, true);
  const account = accountOf('solana:mainnet', await getAddressFromPublicKey(publicKey));
  return {
    name: 'Test Solana Wallet',
    chains: account.chains,
    accounts: [account],
    features: {
      'standard:connect': { connect: () => Promise.resolve({ accounts: [account] }) },
      'solana:signMessage': {
        signMessage: async ({ message }: { message: Uint8Array }) => [
          { signature: await signBytes(privateKey, message) },
        ],
      },
    },
  };
}

export function suiTestWallet(seed: Uint8Array): WalletStandardWallet {
  const keypair = Ed25519Keypair.fromSecretKey(seed);
  const account = accountOf('sui:mainnet', keypair.toSuiAddress());
  return {
    name: 'Test Sui Wallet',
    chains: account.chains,
    accounts: [account],
    features: {
      'standard:connect': { connect: () => Promise.resolve({ accounts: [account] }) },
      'sui:signPersonalMessage': {
        signPersonalMessage: ({ message }: { message: Uint8Array }) =>
          keypair.signPersonalMessage(message),
      },
    },
  };
}

function accountOf(chain: string, address: string): WalletStandardAccount {
  return { address, publicKey: new Uint8Array(), chains: [chain], features: [] };
}

interface AppReady {
  readonly register: (wallet: WalletStandardWallet) => void;
}

export function registerWallet(wallet: WalletStandardWallet): () => void {
  const onAppReady = (event: Event): void => {
    (event as CustomEvent<AppReady>).detail.register(wallet);
  };
  window.addEventListener('wallet-standard:app-ready', onAppReady);
  return () => {
    window.removeEventListener('wallet-standard:app-ready', onAppReady);
  };
}
