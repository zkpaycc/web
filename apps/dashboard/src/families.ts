import { AddressError, createAdapterSet, type AnyFamilyAdapter } from '@zkpay/core';
import { eip155Adapter } from '@zkpay/sdk/evm';
import { solanaAdapter } from '@zkpay/sdk/solana';
import { suiAdapter } from '@zkpay/sdk/sui';

export type Family = 'eip155' | 'solana' | 'sui';

export const ADAPTERS = createAdapterSet([eip155Adapter, solanaAdapter, suiAdapter]);

interface FamilyFacts {
  readonly name: string;
  readonly adapter: AnyFamilyAdapter;
  /** Wallets to name when none is found. */
  readonly wallets: string;
  readonly addressForm: string;
}

const FAMILIES: Readonly<Record<Family, FamilyFacts>> = {
  eip155: {
    name: 'EVM',
    adapter: eip155Adapter,
    wallets: 'MetaMask, Rabby or Coinbase Wallet',
    addressForm: 'It starts with 0x, and 40 characters follow.',
  },
  solana: {
    name: 'Solana',
    adapter: solanaAdapter,
    wallets: 'Phantom or Solflare',
    addressForm: 'It has 32 to 44 letters and digits.',
  },
  sui: {
    name: 'Sui',
    adapter: suiAdapter,
    wallets: 'Slush',
    addressForm: 'It starts with 0x, and 64 characters follow.',
  },
};

export const FAMILY_IDS = Object.keys(FAMILIES) as readonly Family[];

export function isFamily(name: string): name is Family {
  return Object.hasOwn(FAMILIES, name);
}

/** Families can be added on the server, so an unknown one shows under its own name. */
export function familyName(family: string): string {
  return isFamily(family) ? FAMILIES[family].name : family;
}

export function walletExamples(family: Family): string {
  return FAMILIES[family].wallets;
}

const ANY_NETWORK = new Uint8Array();

/** The address as wallets show it. Throws, with words for the person who typed it, when it is not one. */
export function readAddress(family: Family, typed: string): string {
  const { adapter, name, addressForm } = FAMILIES[family];
  try {
    return adapter.formatAddress(adapter.parseAddress(typed.trim()), ANY_NETWORK);
  } catch (cause) {
    if (cause instanceof AddressError && cause.code === 'ADDRESS_CHECKSUM') {
      throw new Error(
        'A letter of this address is wrong. Copy the whole address again from your wallet.',
        { cause },
      );
    }
    throw new Error(`This isn't a valid ${name} address. ${addressForm}`, { cause });
  }
}

export function isSameAddress(family: Family, one: string, other: string): boolean {
  return readAddress(family, one) === readAddress(family, other);
}
