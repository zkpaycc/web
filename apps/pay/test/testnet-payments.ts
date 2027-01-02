import { bcs } from '@mysten/sui/bcs';
import { FAMILY_CODES, decodeId, encodeId } from '@zkpay/core';
import { decodeSolanaPubkeyRaw, formatSolanaAddress } from '@zkpay/chains/solana';
import { deriveSuiRegistryId, formatSuiAddress, parseSuiAddress } from '@zkpay/chains/sui';
import {
  SOL_DEVNET_GENESIS,
  SUI_TESTNET_CHAIN_ID,
  createEip155FixtureReader,
  createSolanaFixtureReader,
  createSuiFixtureReader,
  suiPublish,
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
  id: 'zkpay1qgzszpzv0zk6cgxgnecqj9alhedjtuuf8g773raxtesc5ptgpg5ry8hmklfh4df86csg7lzvfnu00myzsjahy2qzcu9dcaxmel57mudalv3vhg8aldnuyejpvm34vy2pcz5wvnz4098lsm8nrtuxe8',
  deposit: '0xa335f2c84fb047f2c18ca4922913f052e9273f7fbf1b4bf2592602c2f0f4d267',
  reader: createSuiFixtureReader({ chainIdentifier: SUI_TESTNET_CHAIN_ID }),
};

const NOT_LISTED =
  "The contract that this link uses isn't on zkpay's list. If the link is new, try the latest version of this page. Otherwise ask the seller for a new one.";
const OTHER_PROGRAM = formatSolanaAddress(new Uint8Array(32).fill(5));

/** `suiPublish()` with sender and gas owner replaced by `0x55..55`; IDs are `createdId(0/1)`. */
const COPYCAT_SUI_PACKAGE_ID = '0x2f3e6d0a67a6a514894ebff87e00c3743d8c7cfc5f48da0b3380d38b4587541f';
const COPYCAT_SUI_ROOT_ID = '0x2c344d4a4845b00dd8157d0f415c1fad77225089569a38249bfa960d63a4e3fe';

function copycatSuiDeployment() {
  const original = bcs.TransactionData.parse(suiPublish());
  const sender = formatSuiAddress(new Uint8Array(32).fill(0x55));
  const modified = {
    ...original,
    V1: { ...original.V1, sender, gasData: { ...original.V1.gasData, owner: sender } },
  };
  return {
    publish: bcs.TransactionData.serialize(modified).toBytes(),
    packageId: COPYCAT_SUI_PACKAGE_ID,
    rootId: COPYCAT_SUI_ROOT_ID,
    registryId: deriveSuiRegistryId(COPYCAT_SUI_ROOT_ID, 0n),
  };
}

const COPYCAT_SUI = copycatSuiDeployment();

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
    id: withContract(SUI_TESTNET_PAYMENT, parseSuiAddress(COPYCAT_SUI.registryId)),
    reason: 'not-listed',
    advice: NOT_LISTED,
    reader: createSuiFixtureReader({
      chainIdentifier: SUI_TESTNET_CHAIN_ID,
      packageId: COPYCAT_SUI.packageId,
      rootId: COPYCAT_SUI.rootId,
      registryId: COPYCAT_SUI.registryId,
      publish: COPYCAT_SUI.publish,
    }),
  },
] as const;
