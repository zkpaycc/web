import { cleanup, render, type RenderResult } from '@testing-library/react';
import { onTestFinished, vi } from 'vitest';
import { DashboardApp } from '../src/App.tsx';
import type { Destination } from '../src/api/types.ts';
import { storeSession } from '../src/session/session.ts';
import { API_URL, FakeApi, type FakeMerchant } from './fake-api.ts';
import { actionText } from './fake-texts.ts';
import { MY_ADDRESSES, REGISTRY } from './payments.ts';
import { announceEvmWallet, EvmTestWallet } from './wallets.ts';

export const PAY_HOST = 'pay.zkpay.test';

const OWNER_KEY = `0x${'11'.repeat(32)}` as const;
const STAFF_KEY = `0x${'22'.repeat(32)}` as const;
const WALLET = { name: 'Test Wallet', rdns: 'cc.zkpay.test' };

export interface World {
  readonly api: FakeApi;
  readonly owner: EvmTestWallet;
  readonly merchant: FakeMerchant;
}

/** An account with one EVM address that its owner signed for. Nobody is signed in yet. */
export async function accountWith(merchant: Partial<FakeMerchant> = {}): Promise<World> {
  const api = new FakeApi(window.location.origin);
  const owner = new EvmTestWallet(OWNER_KEY);
  const added = api.addMerchant({
    owner: { family: 'eip155', address: owner.address },
    ...merchant,
  });
  added.destinations = [await signedDestination(added, owner), ...added.destinations];
  return { api, owner, merchant: added };
}

/** The same account, with its owner signed in. */
export async function signedInOwner(merchant: Partial<FakeMerchant> = {}): Promise<World> {
  const world = await accountWith(merchant);
  startSession(world.api, world.owner);
  return world;
}

/** The same account, with a staff wallet signed in. */
export async function signedInStaff(): Promise<World & { readonly staff: EvmTestWallet }> {
  const world = await accountWith();
  const staff = new EvmTestWallet(STAFF_KEY);
  world.merchant.staff = [
    {
      id: 'wallet-staff',
      family: 'eip155',
      address: staff.address,
      role: 'staff',
      verified_chain: null,
      added_at: '2026-12-10T10:00:00Z',
    },
  ];
  startSession(world.api, staff);
  return { ...world, staff };
}

/** An address with the owner's real signature behind it. */
export async function signedDestination(
  { id: merchantId, displayName }: FakeMerchant,
  owner: EvmTestWallet,
  {
    family = 'eip155',
    address = MY_ADDRESSES.eip155,
    ...overrides
  }: Partial<Destination> & { readonly address?: string } = {},
): Promise<Destination> {
  const text = actionText(
    'destination.set',
    { family, destination: address, replaces: null },
    { destination: notNeeded, teamWallet: notNeeded },
    { id: merchantId, display_name: displayName },
    { origin: window.location.origin, nonce: 'a1'.repeat(48), issuedAt: '2026-12-01T10:00:00Z' },
  );
  return {
    id: `destination-${address}`,
    family,
    destination: `${FIRST_NETWORK[family] ?? family}:${address}`,
    status: 'active',
    owner_signature: await owner.signInAdvance(text),
    signed_text: text,
    signed_by: `eip155:1:${owner.address.toLowerCase()}`,
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
    ...overrides,
  };
}

const FIRST_NETWORK: Readonly<Record<string, string>> = {
  eip155: 'eip155:1',
  solana: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp',
  sui: 'sui:mainnet',
};

function notNeeded(): never {
  throw new Error('Adding an address names nothing that is already there');
}

/** Offers the wallet to the page and signs it in. */
export function startSession(api: FakeApi, wallet: EvmTestWallet): void {
  offerWallet(wallet);
  keepSession(api, wallet);
}

/** What the browser keeps of a sign-in, without the wallet itself. */
export function keepSession(api: FakeApi, wallet: EvmTestWallet): void {
  storeSession({
    token: api.signIn({ family: 'eip155', address: wallet.address }),
    family: 'eip155',
    address: wallet.address,
    chainId: wallet.chainId,
    walletKey: WALLET.rdns,
  });
}

export function offerWallet(wallet: EvmTestWallet, info = WALLET): void {
  onTestFinished(announceEvmWallet(wallet, info));
}

/** Opens the whole dashboard at an address, as a browser does when the page is loaded. */
export function openApp(api: FakeApi, path: string): RenderResult {
  cleanup();
  window.history.replaceState(null, '', path);
  vi.stubGlobal('fetch', api.fetch);
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  return render(
    <DashboardApp config={{ apiUrl: API_URL, payHost: PAY_HOST, registry: REGISTRY }} />,
  );
}

/** Closes the page and forgets what the browser kept. */
export function closeBrowser(): void {
  cleanup();
  sessionStorage.clear();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
}
