import { DEFAULT_ENDPOINTS, getSnapshot, isOpen, listNetworks } from '@zkpay/registry';
import type { Destinations } from '@zkpay/sdk';
import { API_URL, PAY_URL } from '../links.ts';

export const COIN = 'USDC';

const LIVE = {
  apiUrl: API_URL,
  payOrigin: PAY_URL,
  realtimeUrl: DEFAULT_ENDPOINTS.realtime,
};

export interface Endpoints {
  readonly apiUrl: string;
  readonly payOrigin: string;
  readonly realtimeUrl: string;
}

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

interface Family {
  readonly destinationKey: keyof Destinations;
  readonly exampleWallet: string;
}

const FAMILIES: Readonly<Record<string, Family>> = {
  eip155: { destinationKey: 'evm', exampleWallet: '0x1111111111111111111111111111111111111111' },
  solana: { destinationKey: 'solana', exampleWallet: '7v91N7iZ9mNicL8WfG6cgSCKyRXydQjLh6UYBWwm6y1Q' },
  sui: { destinationKey: 'sui', exampleWallet: '0x1111111111111111111111111111111111111111111111111111111111111111' },
};

/** Never below the least amount that is forwarded, and never above what Circle's faucet gives out. */
export const ITEMS = [
  { name: 'Espresso beans', price: '12.00' },
  { name: 'Coffee mug', price: '15.00' },
  { name: 'Studio hoodie', price: '19.00' },
] as const;

export interface DemoNetwork extends Family {
  readonly caip2: string;
  readonly name: string;
}

export function listDemoNetworks(): DemoNetwork[] {
  const { assets } = getSnapshot();
  return listNetworks({ deployment: isOpen }).flatMap(({ caip2, name, family, testnet }) => {
    const facts = FAMILIES[family];
    const hasCoin = assets.some(({ network, symbol }) => network === caip2 && symbol === COIN);
    return testnet && hasCoin && facts !== undefined ? [{ caip2, name, ...facts }] : [];
  });
}
