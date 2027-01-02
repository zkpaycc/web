import { AddressError } from '@zkpay/core';
import { normalizeAddress } from '@zkpay/sdk';

export type Family = 'eip155' | 'solana' | 'sui';

interface FamilyFacts {
  readonly name: string;
  readonly wallets: string;
  readonly addressForm: string;
}

const FAMILIES: Readonly<Record<Family, FamilyFacts>> = {
  eip155: {
    name: 'EVM',
    wallets: 'MetaMask, Rabby or Coinbase Wallet',
    addressForm: 'It starts with 0x, and 40 characters follow.',
  },
  solana: {
    name: 'Solana',
    wallets: 'Phantom or Solflare',
    addressForm: 'It has 32 to 44 letters and digits.',
  },
  sui: {
    name: 'Sui',
    wallets: 'Slush',
    addressForm: 'It starts with 0x, and 64 characters follow.',
  },
};

export const FAMILY_IDS = Object.keys(FAMILIES) as readonly Family[];

export function isFamily(name: string): name is Family {
  return Object.hasOwn(FAMILIES, name);
}

export function familyName(family: string): string {
  return isFamily(family) ? FAMILIES[family].name : family;
}

export function walletExamples(family: Family): string {
  return FAMILIES[family].wallets;
}

export function readAddress(family: Family, typed: string): string {
  const { name, addressForm } = FAMILIES[family];
  try {
    return normalizeAddress(family, typed.trim());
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
