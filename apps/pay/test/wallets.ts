import { decodeBase58, type Eip1193Provider, type SuiWalletAdapter, type WalletStandardWallet } from '@zkpay/wallets';
import { onTestFinished } from 'vitest';
import type { BrowserWallet } from '../src/wallets/browser-wallets.ts';
import { SOL_DEST, SUI_DEST } from './chain-fixtures.ts';

function answerUntilTheTestEnds(question: string, answer: (event: Event) => void): void {
  window.addEventListener(question, answer);
  onTestFinished(() => {
    window.removeEventListener(question, answer);
  });
}

export function installEvmWallet(name: string, provider: Eip1193Provider, rdns = 'test.wallet'): void {
  answerUntilTheTestEnds('eip6963:requestProvider', () => {
    const info = { uuid: name, name, icon: '', rdns };
    window.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail: { info, provider } }));
  });
}

export function installStandardWallet(wallet: WalletStandardWallet): void {
  answerUntilTheTestEnds('wallet-standard:app-ready', (event) => {
    (event as CustomEvent<{ readonly register: (wallet: WalletStandardWallet) => void }>).detail.register(wallet);
  });
}

export function registerStandardWalletLater(wallet: WalletStandardWallet): () => void {
  let unregister: () => void = () => undefined;
  const detail = ({ register }: { readonly register: (candidate: WalletStandardWallet) => () => void }) => {
    unregister = register(wallet);
  };
  window.dispatchEvent(new CustomEvent('wallet-standard:register-wallet', { detail }));
  return () => {
    unregister();
  };
}

function standardWallet(
  name: string,
  {
    address,
    publicKey,
    chains,
  }: { readonly address: string; readonly publicKey: Uint8Array; readonly chains: readonly string[] },
  feature: string,
  methods: object,
): WalletStandardWallet {
  const accounts = [{ address, publicKey, chains, features: [feature] }];
  return {
    name,
    chains,
    accounts,
    features: { 'standard:connect': { connect: () => Promise.resolve({ accounts }) }, [feature]: methods },
  };
}

export function solanaWallet(
  name: string,
  signTransaction: (...inputs: readonly { readonly transaction: Uint8Array }[]) => Promise<unknown>,
  supportedTransactionVersions: readonly ('legacy' | 0)[] = ['legacy', 0],
  chains: readonly string[] = ['solana:mainnet', 'solana:devnet'],
): WalletStandardWallet {
  const account = { address: SOL_DEST, publicKey: decodeBase58(SOL_DEST), chains };
  return standardWallet(name, account, 'solana:signTransaction', {
    supportedTransactionVersions,
    signTransaction,
  });
}

export function suiWallet(
  name: string,
  signAndExecuteTransaction: (input: unknown) => Promise<unknown>,
  chains: readonly string[] = ['sui:mainnet', 'sui:testnet'],
): WalletStandardWallet {
  const account = { address: SUI_DEST, publicKey: new Uint8Array(32).fill(7), chains };
  return standardWallet(name, account, 'sui:signAndExecuteTransaction', { signAndExecuteTransaction });
}

export function slush({
  refresh = () => undefined,
  ...adapter
}: Partial<SuiWalletAdapter> & { readonly refresh?: () => void }): BrowserWallet {
  return {
    id: 'slush',
    name: 'Slush',
    preferenceKey: 'slush',
    icon: undefined,
    connection: undefined,
    family: 'sui',
    isSingleFamily: true,
    refresh,
    adapter: {
      name: 'Slush',
      chains: ['sui:mainnet'],
      isSingleFamily: true,
      capabilities: { canPay: true, canSignIn: true },
      accounts: [],
      connect: () => Promise.resolve([{ address: SUI_DEST }]),
      signPersonalMessage: () => Promise.resolve({ signature: '' }),
      signAndExecuteTransaction: () => Promise.resolve({ digest: 'SuiDigest1' }),
      ...adapter,
    },
  };
}

export const EVM_ACCOUNT = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8';

export interface EvmWalletStub extends Eip1193Provider {
  readonly asked: readonly string[];
}

type WalletAnswers = Readonly<Record<string, (params: readonly unknown[]) => unknown>>;

export function evmWallet(
  startsOn: number,
  sendTransaction: (transaction: unknown) => string,
  more: WalletAnswers = {},
): EvmWalletStub {
  let chainId = startsOn;
  const asked: string[] = [];
  const answers: WalletAnswers = {
    eth_accounts: () => [EVM_ACCOUNT],
    eth_requestAccounts: () => [EVM_ACCOUNT],
    eth_chainId: () => `0x${chainId.toString(16)}`,
    eth_sendTransaction: ([transaction]) => sendTransaction(transaction),
    wallet_switchEthereumChain: ([wanted]) => {
      chainId = Number((wanted as { readonly chainId: string }).chainId);
      return null;
    },
    ...more,
  };
  return {
    asked,
    // eslint-disable-next-line @typescript-eslint/require-await -- what an answer throws has to reject the promise
    request: async ({ method, params }) => {
      asked.push(method);
      return answers[method]?.(params as readonly unknown[]) ?? null;
    },
  };
}
