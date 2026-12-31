import { FAMILY_CODES, decodeId, encodeId } from '@zkpay/core';
import { decodeSolanaPubkeyRaw, formatSolanaAddress } from '@zkpay/sdk/solana';
import { parseSuiAddress } from '@zkpay/sdk/sui';
import {
  SOL_DEVNET_GENESIS,
  SUI_TESTNET_CHAIN_ID,
  createEip155FixtureReader,
  createSolanaFixtureReader,
  createSuiFixtureReader,
} from './chain-fixtures.ts';

export const SOLANA_DEVNET_PAYMENT = {
  network: 'Solana Devnet',
  id: 'zkpay1qgpszgxwt8d4pq8u93knhnmu4yr3957zuhnv9re87r0mhx2nhkcgjnqr4vsygpyj59k8gxt2sj9a205cr7lfrxehm202slm4yu58ld0uyj74nu3q8dmgqh7xlh9h49u83gqtjgwthy22tre0pa2mynxfc5vsap58gup64r3frpk3xk6z8usfk6g2rqcvw5umhl9',
  deposit: '5mdVVq84FtDhEBULjzc9XmXG2p64QrJLZ2XLTtdFvcn',
  reader: createSolanaFixtureReader({
    genesisHash: SOL_DEVNET_GENESIS,
    programId: '5aWmXKYqdefpqHNAjMrg4pSJVrMP85ikTDQvE4xE4PNq',
  }),
};

export const SUI_TESTNET_PAYMENT = {
  network: 'Sui Testnet',
  id: 'zkpay1qgzszpzv0zk6cgx9j979jrwxyt540s0c83hg3ryph6yz92j3zycj6l2xp6c8lrsh3qsg7lzvfnu00myzsjahy2qzcu9dcaxmel57mudalv3vhg8aldnuyej34ljuwwmnzq6de3wz984hlm2wqgpzwygqgtkr5',
  deposit: '0x0acd39a1ce4f697a42a9e382d9cd851216637c0563b52a117a4f58a04776d36d',
  reader: createSuiFixtureReader({
    chainIdentifier: SUI_TESTNET_CHAIN_ID,
    registryId: '0xc5917c590dc622e957c1f83c6e888c81be8822aa5111312d7d460eb07f8e1788',
    packageId: '0x7722b724eea283751a6d47cb99ad8f03b28a880cf44d6e85f5e9e40be31cd856',
  }),
};

const NOT_LISTED =
  "The contract that this link uses isn't on zkpay's list. If the link is new, try the latest version of this page. Otherwise ask the seller for a new one.";
const OTHER_PROGRAM = formatSolanaAddress(new Uint8Array(32).fill(5));
const OTHER_REGISTRY = `0x${'5'.repeat(64)}`;

function withContract({ id }: { readonly id: string }, anchor: Uint8Array): string {
  return encodeId({ ...decodeId(id).fields, anchor });
}

/** They run our code, but anyone can publish that. */
export const OTHER_CONTRACTS = [
  {
    network: 'Base',
    id: encodeId({
      family: FAMILY_CODES.eip155,
      scheme: 1,
      networkRef: Uint8Array.of(0x21, 0x05),
      anchor: new Uint8Array(20).fill(0x55),
      destination: new Uint8Array(20).fill(0x11),
      nonce: new Uint8Array(16).fill(0x42),
    }),
    reason: 'anchor-mismatch',
    advice: "This link doesn't use the zkpay contract. Tell the seller, and ask them for a new link.",
    reader: createEip155FixtureReader({ deposit: `0x${'6'.repeat(40)}` }),
  },
  {
    network: 'Solana Devnet',
    id: withContract(SOLANA_DEVNET_PAYMENT, decodeSolanaPubkeyRaw(OTHER_PROGRAM)),
    reason: 'not-listed',
    advice: NOT_LISTED,
    reader: createSolanaFixtureReader({ genesisHash: SOL_DEVNET_GENESIS, programId: OTHER_PROGRAM }),
  },
  {
    network: 'Sui Testnet',
    id: withContract(SUI_TESTNET_PAYMENT, parseSuiAddress(OTHER_REGISTRY)),
    reason: 'not-listed',
    advice: NOT_LISTED,
    reader: createSuiFixtureReader({ chainIdentifier: SUI_TESTNET_CHAIN_ID, registryId: OTHER_REGISTRY }),
  },
] as const;
