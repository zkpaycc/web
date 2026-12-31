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

export async function signedInOwner(merchant: Partial<FakeMerchant> = {}): Promise<World> {
  const world = await accountWith(merchant);
  startSession(world.api, world.owner);
  return world;
}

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

export async function signedDestination(
  { id: merchantId, displayName }: FakeMerchant,
  owner: EvmTestWallet,
  {
    family = 'eip155',
    network = FIRST_TESTNET[family] ?? `${family}:testnet`,
    address = MY_ADDRESSES.eip155,
    ...overrides
  }: Partial<Destination> & { readonly address?: string } = {},
): Promise<Destination> {
  const entry = REGISTRY.networks.find((one) => one.caip2 === network);
  const livemode = overrides.livemode ?? !(entry?.testnet ?? true);
  const text = actionText(
    'destination.set',
    { networks: [network], destination: address },
    { destination: notNeeded, teamWallet: notNeeded },
    { id: merchantId, display_name: displayName },
    { origin: window.location.origin, nonce: 'a1'.repeat(48), issuedAt: '2026-12-01T10:00:00Z' },
  );
  return {
    id: `destination-${network}-${address}`,
    family,
    network,
    livemode,
    destination: `${network}:${address}`,
    status: 'active',
    owner_signature: await owner.signInAdvance(text),
    signed_text: text,
    signed_by: `eip155:1:${owner.address.toLowerCase()}`,
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
    ...overrides,
  };
}

const FIRST_TESTNET: Readonly<Record<string, string>> = {
  eip155: 'eip155:84532',
  solana: 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1',
  sui: 'sui:testnet',
};

function notNeeded(): never {
  throw new Error('Adding an address names nothing that is already there');
}

export function startSession(api: FakeApi, wallet: EvmTestWallet): void {
  offerWallet(wallet);
  keepSession(api, wallet);
}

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

function matchMedia(query: string): Partial<MediaQueryList> {
  const [, minWidth] = /\(min-width: (\d+)px\)/.exec(query) ?? [];
  return {
    matches: minWidth !== undefined && window.innerWidth >= Number(minWidth),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  };
}

export function openApp(api: FakeApi, path: string, registry = REGISTRY): RenderResult {
  cleanup();
  window.history.replaceState(null, '', path);
  vi.stubGlobal('fetch', api.fetch);
  vi.stubGlobal('matchMedia', matchMedia);
  Element.prototype.scrollIntoView = () => undefined;
  return render(
    <DashboardApp config={{ apiUrl: API_URL, payHost: PAY_HOST, registry }} />,
  );
}

export function closeBrowser(): void {
  cleanup();
  sessionStorage.clear();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
}
