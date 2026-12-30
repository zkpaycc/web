import { getPublicRpcs } from '@zkpay/registry/public-rpcs';
import { createClient, fallback, http, isHex, recoverMessageAddress } from 'viem';
import { getChainId, verifyMessage } from 'viem/actions';
import { addressOf } from '../accounts.ts';
import type { Destination, Merchant } from '../api/types.ts';
import { ADAPTERS, familyName, isFamily, isSameAddress, type Family } from '../families.ts';
import {
  setDestinations,
  setUpAccount,
  type DestinationTarget,
  type NetworkWallet,
  type OwnerAction,
} from '../owner-actions/actions.ts';
import { issuedAtIn, signingText, type Signer } from '../owner-actions/signing-text.ts';
import type { Session } from '../session/session.ts';

export type OwnerProof =
  | { readonly status: 'confirmed' }
  /** By the wallet that the API names as the owner, while a staff wallet is signed in. */
  | { readonly status: 'signed_by_owner' }
  | { readonly status: 'refused' | 'unchecked'; readonly reason: string };

export interface Reader {
  readonly merchant: Merchant;
  readonly session: Session;
}

interface SigningWallet {
  readonly family: Family;
  readonly address: string;
  readonly chainId: number | undefined;
}

const NODE_TIMEOUT_MS = 5_000;

export async function checkOwnerProof(
  destination: Destination,
  { merchant, session }: Reader,
): Promise<OwnerProof> {
  const name = familyName(destination.family);
  const { signed_text: text, owner_signature: signature } = destination;
  const owner = merchant.role === 'owner' ? ownWallet(session) : walletOnRecord(merchant, destination);
  if (!isFamily(destination.family) || owner === undefined) {
    return { status: 'unchecked', reason: `This page can't check signatures for ${name} yet.` };
  }
  const wallet: NetworkWallet = {
    family: destination.family,
    network: destination.network,
    networkName: destination.network,
    livemode: destination.livemode,
    address: addressOf(destination.destination),
  };
  if (text === null || !isTextFor(wallet, text, { merchant, origin: window.location.origin })) {
    return {
      status: 'refused',
      reason: `The text that the owner signed doesn't name this ${name} address.`,
    };
  }
  try {
    if (await SIGNATURE_CHECKS[owner.family](text, signature, owner)) {
      return { status: merchant.role === 'owner' ? 'confirmed' : 'signed_by_owner' };
    }
  } catch {
    return {
      status: 'unchecked',
      reason: `The owner's signature for the ${name} address could not be checked. Try again.`,
    };
  }
  return {
    status: 'refused',
    reason: `The signature for the ${name} address is not from the owner wallet.`,
  };
}

function ownWallet({ family, address, chainId }: Session): SigningWallet {
  return { family, address, chainId };
}

function walletOnRecord(
  { owner_wallet: owner }: Merchant,
  { signed_by: signedBy }: Destination,
): SigningWallet | undefined {
  const [family = ''] = owner.split(':');
  const chainId = Number(signedBy?.split(':')[1]) || undefined;
  return isFamily(family) ? { family, address: addressOf(owner), chainId } : undefined;
}

function isTextFor(wallet: NetworkWallet, text: string, { merchant, origin }: Signer): boolean {
  const lines = text.split('\n');
  const name = merchantNameIn(lines);
  if (name === null) return false;
  const signer = {
    merchant: { id: merchant.id, display_name: name },
    origin,
  };
  const challenge = { nonce: valueOf('Nonce', lines), issuedAt: issuedAtIn(text) };
  try {
    return actionsNaming(wallet, lines).some(
      (action) => signingText(action, signer, challenge) === text,
    );
  } catch {
    return false;
  }
}

function actionsNaming(wallet: NetworkWallet, lines: readonly string[]): readonly OwnerAction[] {
  const title = lines[0] ?? '';
  if (title === 'zkpay: add your destinations') {
    const listed = lines.flatMap(listedOnboardingWallet);
    const hasMatch = listed.some(
      (item) =>
        item.network === wallet.network &&
        isSameAddress(wallet.family, item.address, wallet.address),
    );
    return hasMatch ? [setUpAccount(listed, true), setUpAccount(listed, false)] : [];
  }

  if (title === 'zkpay: set destinations') {
    const targets = lines.flatMap(parseBatchNetworkLine);
    const hasTarget = targets.some(({ network }) => network === wallet.network);
    if (!hasTarget) return [];
    return [
      setDestinations({
        family: wallet.family,
        livemode: wallet.livemode,
        address: wallet.address,
        targets,
      }),
    ];
  }

  if (title === 'zkpay: add a destination' || title === 'zkpay: change your destination') {
    const match = /^Network: (.*) \(([^()]+)\)$/.exec(
      lines.find((line) => line.startsWith('Network: ')) ?? '',
    );
    if (match?.[1] === undefined || match[2] !== wallet.network) return [];
    const replaced = valueOf('Replaces', lines);
    const target: DestinationTarget = {
      network: match[2],
      networkName: match[1],
      replacedAddress: replaced === '' ? null : replaced,
    };
    return [
      setDestinations({
        family: wallet.family,
        livemode: wallet.livemode,
        address: wallet.address,
        targets: [target],
      }),
    ];
  }

  return [];
}

function parseBatchNetworkLine(line: string): readonly DestinationTarget[] {
  const match = /^Network: (.*) \(([^()]+)\), (new|replaces (.+))$/.exec(line);
  if (match?.[1] === undefined || match[2] === undefined) return [];
  return [
    {
      networkName: match[1],
      network: match[2],
      replacedAddress: match[4] ?? null,
    },
  ];
}

function listedOnboardingWallet(line: string): readonly Omit<NetworkWallet, 'livemode'>[] {
  const match = /^Destination \((.*), ([^(),]+)\): (.+)$/.exec(line);
  if (match?.[1] === undefined || match[2] === undefined || match[3] === undefined) return [];
  const family = match[2].split(':')[0] ?? '';
  if (!isFamily(family)) return [];
  return [
    {
      family,
      networkName: match[1],
      network: match[2],
      address: match[3],
    },
  ];
}

function merchantNameIn(lines: readonly string[]): string | null {
  return /^Merchant: (.*) \([^()]*\)$/.exec(lines[2] ?? '')?.[1] ?? null;
}

function valueOf(label: string, lines: readonly string[]): string {
  const start = `${label}: `;
  return lines.find((line) => line.startsWith(start))?.slice(start.length) ?? '';
}

const SIGNATURE_CHECKS: Readonly<
  Record<Family, (text: string, signature: string, owner: SigningWallet) => Promise<boolean>>
> = {
  eip155: isSignedByEvmWallet,
  solana: isSignedBySolanaWallet,
  sui: isSignedBySuiWallet,
};

async function isSignedByEvmWallet(
  message: string,
  signature: string,
  { address, chainId }: SigningWallet,
): Promise<boolean> {
  if (!isHex(signature) || !isHex(address)) return false;
  const signer = await recoverMessageAddress({ message, signature }).catch(() => undefined);
  if (signer !== undefined && isSameAddress('eip155', signer, address)) return true;
  if (chainId === undefined) throw new Error('Nothing says which network this wallet is on.');
  const nodes = getPublicRpcs(`eip155:${String(chainId)}`).map((url) =>
    http(url, { timeout: NODE_TIMEOUT_MS }),
  );
  const client = createClient({ transport: fallback(nodes, { retryCount: 0 }) });
  await assertReachable(client);
  return verifyMessage(client, { address, message, signature });
}

/** viem answers "not signed" for a contract wallet when no node can be reached. */
async function assertReachable(client: Parameters<typeof getChainId>[0]): Promise<void> {
  await getChainId(client);
}

async function isSignedBySolanaWallet(
  text: string,
  signature: string,
  { address }: SigningWallet,
): Promise<boolean> {
  const publicKey = ADAPTERS.getByFamily('solana')?.parseAddress(address) ?? new Uint8Array();
  const key = await crypto.subtle.importKey('raw', copyOf(publicKey), 'Ed25519', false, ['verify']);
  return crypto.subtle.verify('Ed25519', key, bytesOf(signature), new TextEncoder().encode(text));
}

async function isSignedBySuiWallet(
  text: string,
  signature: string,
  { address }: SigningWallet,
): Promise<boolean> {
  const { isValidPersonalMessageSignature } = await import('@mysten/sui/verify');
  return isValidPersonalMessageSignature(text, signature, { address, offline: true });
}

function bytesOf(base64: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
}

function copyOf(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  return new Uint8Array(bytes);
}
