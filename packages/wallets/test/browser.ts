import { onTestFinished } from 'vitest';
import type { Eip1193Provider, WalletStandardWallet } from '../src/index.ts';

type Registered = (() => void) | undefined;

interface WalletRegistry {
  readonly register: (...wallets: readonly unknown[]) => Registered;
}

export interface AnnouncedInfo {
  readonly uuid?: string;
  readonly name?: string;
  readonly rdns?: string;
  readonly icon?: unknown;
}

export function announceEvmWallet(provider: Eip1193Provider, info: AnnouncedInfo = {}): void {
  const detail = { info: { uuid: 'test-wallet', name: 'Test Wallet', rdns: 'test.wallet', icon: '', ...info }, provider };
  window.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail }));
}

/** An extension that was there before the page: it answers every page that looks for wallets. */
export function installEvmWallet(provider: Eip1193Provider, info?: AnnouncedInfo): void {
  answerUntilTheTestEnds('eip6963:requestProvider', () => {
    announceEvmWallet(provider, info);
  });
}

export function installStandardWallets(...wallets: readonly WalletStandardWallet[]): void {
  answerUntilTheTestEnds('wallet-standard:app-ready', (event) => {
    (event as CustomEvent<WalletRegistry>).detail.register(...wallets);
  });
}

/** An extension that starts after the page. Returns what takes the wallets away again. */
export function registerStandardWallets(...wallets: readonly unknown[]): () => void {
  const unregister: Registered[] = [];
  const detail = ({ register }: WalletRegistry): void => {
    unregister.push(register(...wallets));
  };
  window.dispatchEvent(new CustomEvent('wallet-standard:register-wallet', { detail }));
  return () => {
    for (const take of unregister) take?.();
  };
}

function answerUntilTheTestEnds(question: string, answer: (event: Event) => void): void {
  window.addEventListener(question, answer);
  onTestFinished(() => {
    window.removeEventListener(question, answer);
  });
}
