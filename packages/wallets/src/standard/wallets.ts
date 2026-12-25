import type { WalletStandardWallet } from './types.ts';

type RegisterWalletCallback = (api: {
  readonly register: (...wallets: readonly WalletStandardWallet[]) => () => void;
}) => void;

function isWalletStandardWallet(value: unknown): value is WalletStandardWallet {
  if (typeof value !== 'object' || value === null) return false;
  const w = value as Record<string, unknown>;
  return (
    typeof w['name'] === 'string' &&
    Array.isArray(w['chains']) &&
    typeof w['features'] === 'object' &&
    w['features'] !== null
  );
}

/**
 * Discovers Wallet Standard wallets via `wallet-standard:app-ready` and
 * `wallet-standard:register-wallet` (`WAL-08`, `PAY-11`, `PAY-13`).
 */
export function discoverWalletStandardWallets(
  win: Window | undefined = typeof window !== 'undefined' ? window : undefined,
): WalletStandardWallet[] {
  if (win === undefined) return [];
  const found = new Map<string, WalletStandardWallet>();

  const register = (...wallets: readonly WalletStandardWallet[]): (() => void) => {
    for (const wallet of wallets) {
      if (isWalletStandardWallet(wallet)) {
        found.set(wallet.name.toLowerCase(), wallet);
      }
    }
    return () => {
      for (const wallet of wallets) {
        if (isWalletStandardWallet(wallet)) {
          found.delete(wallet.name.toLowerCase());
        }
      }
    };
  };

  const onRegister = (ev: Event): void => {
    const detail = (ev as CustomEvent<RegisterWalletCallback | undefined>).detail;
    if (typeof detail === 'function') {
      detail({ register });
    }
  };

  win.addEventListener('wallet-standard:register-wallet', onRegister);
  win.dispatchEvent(
    new CustomEvent('wallet-standard:app-ready', {
      detail: { register },
      bubbles: false,
      cancelable: false,
    }),
  );
  win.removeEventListener('wallet-standard:register-wallet', onRegister);

  return [...found.values()];
}
