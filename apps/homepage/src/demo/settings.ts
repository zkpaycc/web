import { getSnapshot, isOpen, listNetworks } from '@zkpay/registry';
import { API_URL, PAY_URL } from '../links.ts';

export const COIN = 'USDC';

const LIVE = {
  apiUrl: API_URL,
  payOrigin: PAY_URL,
  realtimeUrl: 'wss://rt.zkpay.cc',
};

export type Endpoints = Readonly<typeof LIVE>;

export function findEndpoints({ hostname, search }: Pick<Location, 'hostname' | 'search'>): Endpoints {
  if (hostname !== 'localhost' && hostname !== '127.0.0.1') return LIVE;
  const params = new URLSearchParams(search);
  const read = (name: string, live: string) => (params.get(name) ?? live).replace(/\/+$/, '');
  return {
    apiUrl: read('api', LIVE.apiUrl),
    payOrigin: read('pay', LIVE.payOrigin),
    realtimeUrl: read('rt', LIVE.realtimeUrl),
  };
}

const EXAMPLE_WALLETS: Readonly<Record<string, string>> = {
  eip155: '0x1111111111111111111111111111111111111111',
  solana: '7v91N7iZ9mNicL8WfG6cgSCKyRXydQjLh6UYBWwm6y1Q',
  sui: '0x1111111111111111111111111111111111111111111111111111111111111111',
};

export interface DemoNetwork {
  readonly caip2: string;
  readonly name: string;
  readonly exampleWallet: string;
}

export function listDemoNetworks(): DemoNetwork[] {
  const { assets } = getSnapshot();
  return listNetworks({ deployment: isOpen }).flatMap(({ caip2, name, family, testnet }) => {
    const exampleWallet = EXAMPLE_WALLETS[family];
    const hasCoin = assets.some(({ network, symbol }) => network === caip2 && symbol === COIN);
    return testnet && hasCoin && exampleWallet !== undefined ? [{ caip2, name, exampleWallet }] : [];
  });
}
