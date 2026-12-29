import { createRegistryClient, getSnapshot, isOpen } from '@zkpay/registry';

export const COIN = 'USDC';

const LIVE = {
  apiUrl: 'https://api.zkpay.cc',
  payOrigin: 'https://pay.zkpay.cc',
  realtimeUrl: 'wss://rt.zkpay.cc',
};

export type Endpoints = Readonly<typeof LIVE>;

/** On localhost, `?api=`, `?pay=` and `?rt=` point the demo at a local backend. */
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

const EXAMPLE_WALLETS = {
  eip155: '0x1111111111111111111111111111111111111111',
  solana: '7v91N7iZ9mNicL8WfG6cgSCKyRXydQjLh6UYBWwm6y1Q',
  sui: '0x1111111111111111111111111111111111111111111111111111111111111111',
};

export interface DemoNetwork {
  readonly id: string;
  readonly name: string;
  readonly exampleWallet: string;
}

function hasExampleWallet(family: string): family is keyof typeof EXAMPLE_WALLETS {
  return Object.hasOwn(EXAMPLE_WALLETS, family);
}

export function listDemoNetworks(): DemoNetwork[] {

  const snapshot = getSnapshot();
  return createRegistryClient(snapshot)
    .listNetworks({ deployment: isOpen })
    .flatMap(({ caip2, name, family, testnet }) =>
      testnet && hasExampleWallet(family) && snapshot.assets.some(({ network, symbol }) => network === caip2 && symbol === COIN)
        ? [{ id: caip2, name, exampleWallet: EXAMPLE_WALLETS[family] }]
        : [],
    );
}
