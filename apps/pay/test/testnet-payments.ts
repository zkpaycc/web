import {
  createEip155FixtureReader,
  createSolanaFixtureReader,
  createSuiFixtureReader,
  publishedSolanaElf,
  publishedSuiModule,
  withLastByteChanged,
} from './chain-fixtures.ts';

const DEVNET_GENESIS = 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG';
const SUI_TESTNET_CHAIN_ID = '69WiPg3DAQiwdxfncX6wYQ2siKwAe6L9BZthQea3JNMD';

export const SOLANA_DEVNET_PAYMENT = {
  network: 'Solana Devnet',
  id: 'zkpay1qgpszgxwt8d4pq8u93knhnmu4yr3957zuhnv9re87r0mhx2nhkcgjnqr4vsygpyj59k8gxt2sj9a205cr7lfrxehm202slm4yu58ld0uyj74nu3q8dmgqh7xlh9h49u83gqtjgwthy22tre0pa2mynxfc5vsap58gup64r3frpk3xk6z8usfk6g2rqcvw5umhl9',
  deposit: '5mdVVq84FtDhEBULjzc9XmXG2p64QrJLZ2XLTtdFvcn',
  reader: createSolanaFixtureReader({
    genesisHash: DEVNET_GENESIS,
    programId: '5aWmXKYqdefpqHNAjMrg4pSJVrMP85ikTDQvE4xE4PNq',
  }),
};

export const SUI_TESTNET_PAYMENT = {
  network: 'Sui Testnet',
  id: 'zkpay1qgzszpzv0zk6cgz0y4gx0q9j9jjtvp4pr0fju7rau06f4x2q8ac67lmvsmnyqrq02ysg7lzvfnu00myzsjahy2qzcu9dcaxmel57mudalv3vhg8aldnuyej34ljuwwmnzq6de3wz984hlm2wqgpzwygtptk64',
  deposit: '0x0cb3fcf372ecf9b49e64ae16461575616b7f0aa1d42ef2a0bce3387c5daa40a9',
  reader: createSuiFixtureReader({
    chainIdentifier: SUI_TESTNET_CHAIN_ID,
    registryId: '0x4f25506780b22ca4b606a11bd32e787de3f49a99403f71af7f6c86e6400c0f51',
  }),
};

export const REPLACED_PAYMENTS = [
  {
    network: 'Base Sepolia',
    id: 'zkpay1qgqszqcpfg6pgu3xvc4l7p60pc3mrtuk6tylzqvjr572v9q3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyfxn49wftp6tkjc2vkzncuwfm7uqy2qxm9a2wzzc4pxvd88j225rmprrreaealqyqucj6qqceudff',
    deposit: '0x3Fc7094f52859B6e37Aa300F994D390f9D1E1D80',
    reason: 'anchor-mismatch',
    reader: createEip155FixtureReader({ deposit: '0x3Fc7094f52859B6e37Aa300F994D390f9D1E1D80' }),
  },
  {
    network: 'Solana Devnet',
    id: 'zkpay1qgpszgxwt8d4pq8u93knhnmu4yr3957zuhnv9re87r0mhx2nhkcgjnqr4vswc26xxx7es7857dfq6wc7ktdkf5yxf7aamxm7zlaxgdl60glf2ffq8dmgqh7xlh9h49u83gqtjgwthy22tre0pa2mynxfc5vsap58gup64r3frpk3xk6z8usfk6g2rqcvwcnxkzd',
    deposit: 'GngubZmus8wPVb2R9aM1QmsVNqxLWnfVTKtQ9GY3qAxy',
    reason: 'code-mismatch',
    reader: createSolanaFixtureReader({
      genesisHash: DEVNET_GENESIS,
      programId: 'GtuVLcrGGWugFDejqroiX5ZH7TZrH4ngTRwbJ4jQyy3a',
      elf: withLastByteChanged(publishedSolanaElf()),
    }),
  },
  {
    network: 'Sui Testnet',
    id: 'zkpay1qgzszpzv0zk6cg9ltfye5mnd5v6x53h56uwf8tlqudd86676z6h4eu9k5v6e0xp08ysg7lzvfnu00myzsjahy2qzcu9dcaxmel57mudalv3vhg8aldnuyej34ljuwwmnzq6de3wz984hlm2wqgpzwyg85ys9k',
    deposit: '0x33ab2c8122963f90cd05d3396a98913154bd787e831623fa53fda6cb4ce1b9fe',
    reason: 'code-mismatch',
    reader: createSuiFixtureReader({
      chainIdentifier: SUI_TESTNET_CHAIN_ID,
      registryId: '0xbf5a499a6e6da3346a46f4d71c93afe0e35a7d6bda16af5cf0b6a33597982f39',
      module: withLastByteChanged(publishedSuiModule()),
    }),
  },
];
