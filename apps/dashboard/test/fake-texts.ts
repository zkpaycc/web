import type { Destination, Merchant } from '../src/api/types.ts';
import { addressOf } from '../src/accounts.ts';
import { findNetwork, networkName } from '../src/payments/registry.ts';
import { REGISTRY } from './payments.ts';

interface Fields {
  readonly [name: string]: unknown;
}

export interface Found {
  readonly destination: (reference: unknown) => {
    family: string;
    network: string;
    networkName: string;
    livemode: boolean;
    address: string;
  };
  readonly activeFor?: (network: string) => { network: string; address: string } | undefined;
  readonly teamWallet: (id: unknown) => { family: string; address: string; role: string };
}

type Writer = (params: Fields, found: Found) => readonly string[];

const NEW_IDS = 'Applies to: new ids only; issued ids keep paying their own destination';

function compareCodeUnits(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function isLivemode(network: string): boolean {
  const entry = findNetwork(REGISTRY, network);
  return entry === undefined ? !network.includes('testnet') && !network.includes('sepolia') : !entry.testnet;
}

const WRITERS: Readonly<Record<string, Writer>> = {
  'destination.set': ({ networks, destination }, found) => {
    const ordered = [...(networks as string[])].sort(compareCodeUnits);
    const first = ordered[0] ?? '';
    const modeLine = `Mode: ${isLivemode(first) ? 'live' : 'test'}`;
    if (ordered.length === 1) {
      const replaced = found.activeFor?.(first);
      return [
        replaced === undefined ? 'add a destination' : 'change your destination',
        modeLine,
        `Network: ${networkName(REGISTRY, first)} (${first})`,
        `New destination: ${String(destination)}`,
        ...(replaced === undefined ? [] : [`Replaces: ${replaced.address}`]),
        NEW_IDS,
      ];
    }
    return [
      'set destinations',
      modeLine,
      `New destination: ${String(destination)}`,
      ...ordered.map((network) => {
        const replaced = found.activeFor?.(network);
        return `Network: ${networkName(REGISTRY, network)} (${network}), ${
          replaced === undefined ? 'new' : `replaces ${replaced.address}`
        }`;
      }),
      NEW_IDS,
    ];
  },
  'destination.retire': (params, found) => {
    const { network, networkName: name, livemode, address } = found.destination(
      params['destination_id'],
    );
    return [
      'retire a destination',
      `Mode: ${livemode ? 'live' : 'test'}`,
      `Network: ${name} (${network})`,
      `Destination: ${address}`,
    ];
  },
  'onboarding.setup': (params) => [
    'add your destinations',
    ...(params['destinations'] as { network: string; destination: string }[]).map(
      ({ network, destination }) =>
        `Destination (${networkName(REGISTRY, network)}, ${network}): ${destination}`,
    ),
    ...(params['create_starter_keys'] === true
      ? ['Starter API keys: test + live (payments:read, payments:write)']
      : []),
  ],
  'api_key.create': ({ name, scopes, test_mode: isTest }) => [
    'create an API key',
    `Key name: ${String(name)}`,
    `Scopes: ${(scopes as string[]).join(', ')}`,
    `Mode: ${isTest === true ? 'test' : 'live'}`,
  ],
  'wallet.link': ({ family, address, role }) => [
    'invite a wallet',
    `Wallet: ${String(address)} (${String(family)})`,
    `Role: ${String(role)}`,
  ],
  'wallet.remove': (params, found) => {
    const { family, address, role } = found.teamWallet(params['wallet_id']);
    return [
      'remove a wallet',
      `Wallet: ${address} (${family})`,
      `Role: ${role}`,
      `Wallet id: ${String(params['wallet_id'])}`,
    ];
  },
  'webhook_endpoint.create': ({ url }) => [
    'add a webhook endpoint',
    `URL: ${String(url)}`,
    'Event types: all',
  ],
};

interface Stamp {
  readonly origin: string;
  readonly nonce: string;
  readonly issuedAt: string;
}

type Named = Pick<Merchant, 'id' | 'display_name'>;

export function actionText(
  action: string,
  params: Fields,
  found: Found,
  merchant: Named,
  stamp: Stamp,
  destinations?: readonly Pick<Destination, 'network' | 'status' | 'destination'>[],
): string {
  const enrichedFound: Found =
    destinations === undefined
      ? found
      : {
          ...found,
          activeFor: (network) => {
            const active = destinations.find((d) => d.network === network && d.status === 'active');
            return active === undefined
              ? undefined
              : { network: active.network, address: addressOf(active.destination) };
          },
        };
  const [title = '', ...lines] = WRITERS[action]?.(params, enrichedFound) ?? [];
  return ownerText(title, lines, merchant, stamp);
}

export function ownerText(
  title: string,
  lines: readonly string[],
  { id, display_name: name }: Named,
  { origin, nonce, issuedAt }: Stamp,
): string {
  return [
    `zkpay: ${title}`,
    '',
    `Merchant: ${name ?? 'Merchant'} (${id})`,
    `Origin: ${origin}`,
    ...lines,
    `Nonce: ${nonce}`,
    `Issued At: ${issuedAt}`,
  ].join('\n');
}
