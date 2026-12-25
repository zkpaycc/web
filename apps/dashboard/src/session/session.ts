import { isFamily, type Family } from '../families.ts';

export interface Session {
  readonly token: string;
  readonly family: Family;
  /** Read from the wallet itself, never from the API. */
  readonly address: string;
  /** The network of an EVM sign-in. A contract wallet exists only there. */
  readonly chainId?: number;
  readonly walletKey: string;
}

const STORAGE_KEY = 'zkpay.session';

export function readSession(): Session | undefined {
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null');
    return isSession(stored) ? stored : undefined;
  } catch {
    // A page without storage starts signed out.
    return undefined;
  }
}

export function storeSession(session: Session | undefined): void {
  try {
    if (session === undefined) sessionStorage.removeItem(STORAGE_KEY);
    else sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Without storage the session lasts until the page is closed.
  }
}

function isSession(value: unknown): value is Session {
  if (typeof value !== 'object' || value === null) return false;
  const { token, family, address, walletKey } = value as Partial<Record<keyof Session, unknown>>;
  return (
    typeof token === 'string' &&
    typeof family === 'string' &&
    isFamily(family) &&
    typeof address === 'string' &&
    typeof walletKey === 'string'
  );
}
