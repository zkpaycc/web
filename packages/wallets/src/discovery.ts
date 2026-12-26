/** Only a picture that the wallet brings along: any other address would tell its server who opens this page. */
export function iconOf(icon: unknown): { readonly icon?: string } {
  return typeof icon === 'string' && icon.startsWith('data:image/') ? { icon } : {};
}

export function browserWindow(): Window | undefined {
  return typeof window === 'undefined' ? undefined : window;
}

type Subscribe<T> = (onWallets: (wallets: readonly T[]) => void, win?: Window) => () => void;

/** Relies on a first list that comes before `subscribe` returns. */
export function currentWallets<T>(subscribe: Subscribe<T>, win: Window | undefined): readonly T[] {
  let current: readonly T[] = [];
  const stop = subscribe((wallets) => {
    current = wallets;
  }, win);
  stop();
  return current;
}
