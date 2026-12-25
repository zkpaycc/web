import type { Eip1193Provider } from '../src/index.ts';

type Answer = (params: readonly unknown[]) => unknown;

export interface EvmTestWallet extends Eip1193Provider {
  readonly asked: readonly string[];
  readonly emit: (event: string, value?: unknown) => void;
  readonly listenerCount: () => number;
}

export interface EvmTestWalletOptions {
  readonly accounts?: readonly string[];
  readonly chainId?: () => number;
  readonly answers?: Readonly<Record<string, Answer>>;
}

export function evmTestWallet({
  accounts = [],
  chainId = () => 1,
  answers = {},
}: EvmTestWalletOptions = {}): EvmTestWallet {
  const asked: string[] = [];
  const listeners = new Map<string, Set<(...args: unknown[]) => void>>();
  const all: Readonly<Record<string, Answer>> = {
    eth_accounts: () => accounts,
    eth_requestAccounts: () => accounts,
    eth_chainId: () => `0x${chainId().toString(16)}`,
    net_version: () => String(chainId()),
    ...answers,
  };
  return {
    asked,
    request: ({ method, params }) => {
      asked.push(method);
      return new Promise((resolve) => {
        const answer = all[method];
        if (answer === undefined) throw new Error(`The test wallet does not know ${method}`);
        resolve(answer((params ?? []) as readonly unknown[]));
      });
    },
    on: (event, listener) => {
      listeners.set(event, (listeners.get(event) ?? new Set()).add(listener));
    },
    removeListener: (event, listener) => {
      listeners.get(event)?.delete(listener);
    },
    emit: (event, value) => {
      for (const listener of listeners.get(event) ?? []) listener(value);
    },
    listenerCount: () => [...listeners.values()].reduce((sum, { size }) => sum + size, 0),
  };
}
