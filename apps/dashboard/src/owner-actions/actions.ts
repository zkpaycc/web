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

interface Pinned extends WalletAddress {
  readonly id: string;
}

const NEW_IDS_ONLY = 'Applies to: new ids only; issued ids keep paying their own destination';

export function addDestination({ family, address }: WalletAddress) {
  const destination = readAddress(family, address);
  return {
    action: 'destination.set',
    params: { family, destination },
    title: 'add a destination',
    lines: [`Network family: ${family}`, `New destination: ${destination}`, NEW_IDS_ONLY],
  } as const satisfies OwnerAction;
}

export function changeDestination({ family, address }: WalletAddress, replaced: Omit<Pinned, 'family'>) {
  const destination = readAddress(family, address);
  return {
    action: 'destination.set',
    params: { family, destination },
    title: 'change your destination',
    lines: [
      `Network family: ${family}`,
      `New destination: ${destination}`,
      `Replaces: ${readAddress(family, replaced.address)}`,
      NEW_IDS_ONLY,
    ],
  } as const satisfies OwnerAction;
}

export function retireDestination({ id, family, address }: Pinned) {
  return {
    action: 'destination.retire',
    params: { destination_id: id },
    title: 'retire a destination',
    lines: [`Network family: ${family}`, `Destination: ${readAddress(family, address)}`],
  } as const satisfies OwnerAction;
}

export function setUpAccount(wallets: readonly WalletAddress[], createStarterKeys: boolean) {
  const destinations = wallets.map(({ family, address }) => ({
    family,
    destination: readAddress(family, address),
  }));
  return {
    action: 'onboarding.setup',
    params: { destinations, create_starter_keys: createStarterKeys },
    title: 'add your destinations',
    lines: [
      ...destinations.map(({ family, destination }) => `Destination (${family}): ${destination}`),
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
  const params = { name: name.trim(), scopes: scopes.toSorted(), test_mode: testMode };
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

export function removeWallet({ id, family, address, role }: Pinned & { readonly role: string }) {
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
