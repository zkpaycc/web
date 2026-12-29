import type { Merchant } from '../src/api/types.ts';

interface Fields {
  readonly [name: string]: unknown;
}

export interface Found {
  readonly destination: (reference: unknown) => { family: string; address: string };
  readonly activeFor?: (family: string) => { family: string; address: string } | undefined;
  readonly teamWallet: (id: unknown) => { family: string; address: string; role: string };
}

type Writer = (params: Fields, found: Found) => readonly string[];

const NEW_IDS = 'Applies to: new ids only; issued ids keep paying their own destination';

/** The words of each owner action, written down apart from the dashboard's own. */
const WRITERS: Readonly<Record<string, Writer>> = {
  'destination.set': ({ family, destination }, found) => {
    const replaced = found.activeFor?.(String(family));
    return [
      replaced === undefined ? 'add a destination' : 'change your destination',
      `Network family: ${String(family)}`,
      `New destination: ${String(destination)}`,
      ...(replaced === undefined ? [] : [`Replaces: ${replaced.address}`]),
      NEW_IDS,
    ];
  },
  'destination.retire': (params, found) => {
    const { family, address } = found.destination(params['destination_id']);
    return ['retire a destination', `Network family: ${family}`, `Destination: ${address}`];
  },
  'onboarding.setup': (params) => [
    'add your destinations',
    ...(params['destinations'] as { family: string; destination: string }[]).map(
      ({ family, destination }) => `Destination (${family}): ${destination}`,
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
  destinations?: readonly { readonly family: string; readonly status: string; readonly destination: string }[],
): string {
  const enrichedFound: Found =
    destinations === undefined
      ? found
      : {
          ...found,
          activeFor: (family) => {
            const active = destinations.find((d) => d.family === family && d.status === 'active');
            return active === undefined
              ? undefined
              : { family: active.family, address: active.destination.slice(active.destination.lastIndexOf(':') + 1) };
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
