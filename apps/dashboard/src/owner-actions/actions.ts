import type { ApiClient } from '../api/client.ts';
import { readAddress, type Family } from '../families.ts';
import type { ActionText } from './signing-text.ts';

type ActionRequest = NonNullable<
  Parameters<typeof ApiClient.prototype.post<'/v2/auth/actions'>>[1]
>['body'];

export interface OwnerAction extends ActionText, ActionRequest {}

export interface WalletAddress {
  readonly family: Family;
  readonly address: string;
}

export interface NetworkWallet extends WalletAddress {
  readonly network: string;
  readonly networkName: string;
  readonly livemode: boolean;
}

export interface DestinationTarget {
  readonly network: string;
  readonly networkName: string;
  readonly replacedAddress: string | null;
}

interface Pinned extends NetworkWallet {
  readonly id: string;
}

const NEW_IDS_ONLY = 'Applies to: new ids only; issued ids keep paying their own destination';

function compareCodeUnits(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function setDestinations({
  family,
  livemode,
  address,
  targets,
}: {
  readonly family: Family;
  readonly livemode: boolean;
  readonly address: string;
  readonly targets: readonly DestinationTarget[];
}) {
  const destination = readAddress(family, address);
  const ordered = targets.toSorted((a, b) => compareCodeUnits(a.network, b.network));
  const networks = ordered.map(({ network }) => network);
  const modeLine = `Mode: ${livemode ? 'live' : 'test'}`;

  if (ordered.length === 1 && ordered[0] !== undefined) {
    const { network, networkName, replacedAddress } = ordered[0];
    return {
      action: 'destination.set',
      params: { networks, destination },
      title: replacedAddress === null ? 'add a destination' : 'change your destination',
      lines: [
        modeLine,
        `Network: ${networkName} (${network})`,
        `New destination: ${destination}`,
        ...(replacedAddress === null ? [] : [`Replaces: ${readAddress(family, replacedAddress)}`]),
        NEW_IDS_ONLY,
      ],
    } as const satisfies OwnerAction;
  }

  return {
    action: 'destination.set',
    params: { networks, destination },
    title: 'set destinations',
    lines: [
      modeLine,
      `New destination: ${destination}`,
      ...ordered.map(
        ({ network, networkName, replacedAddress }) =>
          `Network: ${networkName} (${network}), ${
            replacedAddress === null
              ? 'new'
              : `replaces ${readAddress(family, replacedAddress)}`
          }`,
      ),
      NEW_IDS_ONLY,
    ],
  } as const satisfies OwnerAction;
}

export function retireDestination({
  id,
  family,
  network,
  networkName,
  livemode,
  address,
}: Pinned) {
  return {
    action: 'destination.retire',
    params: { destination_id: id },
    title: 'retire a destination',
    lines: [
      `Mode: ${livemode ? 'live' : 'test'}`,
      `Network: ${networkName} (${network})`,
      `Destination: ${readAddress(family, address)}`,
    ],
  } as const satisfies OwnerAction;
}

export function setUpAccount(
  wallets: readonly Omit<NetworkWallet, 'livemode'>[],
  createStarterKeys: boolean,
) {
  const normalized = wallets.map(({ family, network, networkName, address }) => ({
    network,
    networkName,
    destination: readAddress(family, address),
  }));
  return {
    action: 'onboarding.setup',
    params: {
      destinations: normalized.map(({ network, destination }) => ({ network, destination })),
      create_starter_keys: createStarterKeys,
    },
    title: 'add your destinations',
    lines: [
      ...normalized.map(
        ({ networkName, network, destination }) =>
          `Destination (${networkName}, ${network}): ${destination}`,
      ),
      ...(createStarterKeys
        ? ['Starter API keys: test + live (payments:read, payments:write)']
        : []),
    ],
  } as const satisfies OwnerAction;
}

export type KeyScope = 'payments:read' | 'payments:write';

export function createApiKey({
  name,
  scopes,
  testMode,
}: {
  readonly name: string;
  readonly scopes: readonly KeyScope[];
  readonly testMode: boolean;
}) {
  const params = { name: name.trim(), scopes: scopes.toSorted(), livemode: !testMode };
  return {
    action: 'api_key.create',
    params,
    title: 'create an API key',
    lines: [
      `Key name: ${params.name}`,
      `Scopes: ${params.scopes.join(', ')}`,
      `Mode: ${testMode ? 'test' : 'live'}`,
    ],
  } as const satisfies OwnerAction;
}

export function inviteWallet({ family, address }: WalletAddress) {
  const wallet = readAddress(family, address);
  return {
    action: 'wallet.link',
    params: { family, address: wallet, role: 'staff' },
    title: 'invite a wallet',
    lines: [`Wallet: ${wallet} (${family})`, 'Role: staff'],
  } as const satisfies OwnerAction;
}

export function removeWallet({
  id,
  family,
  address,
  role,
}: WalletAddress & { readonly id: string; readonly role: string }) {
  return {
    action: 'wallet.remove',
    params: { wallet_id: id },
    title: 'remove a wallet',
    lines: [
      `Wallet: ${readAddress(family, address)} (${family})`,
      `Role: ${role}`,
      `Wallet id: ${id}`,
    ],
  } as const satisfies OwnerAction;
}

export function addWebhookEndpoint(typed: string) {
  const url = typed.trim();
  const parsed = URL.canParse(url) ? new URL(url) : undefined;
  const isDevLocal =
    import.meta.env.DEV &&
    parsed?.protocol === 'http:' &&
    (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
  if (parsed === undefined || (parsed.protocol !== 'https:' && !isDevLocal)) {
    throw new Error('Enter the whole address of your endpoint. It has to start with https://.');
  }
  const params = { url, types: null };
  return {
    action: 'webhook_endpoint.create',
    params,
    title: 'add a webhook endpoint',
    lines: [`URL: ${url}`, 'Event types: all'],
  } as const satisfies OwnerAction;
}
