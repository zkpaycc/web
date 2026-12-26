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
  id: 'zkpay1qgpszgxwt8d4pq8u93knhnmu4yr3957zuhnv9re87r0mhx2nhkcgjnqr4vsz7xg946m4v4kd6xw0l9ps7k8cmmk8suh58x0uyl3q6r93hg4azt3q8dmgqh7xlh9h49u83gqtjgwthy22tre0pa2mynxfc5vsap58gup64r3frpk3xk6z8usfk6g2rqcvwfnuvrt',
  deposit: 'DifbPD9HSVA3CgPXZZuNJqS75sNkUHP9AsDjiZsJkZPr',
  reader: createSolanaFixtureReader({
    genesisHash: DEVNET_GENESIS,
    programId: '4ArHunTVsxCx2EQuw4nZXJrefKqyB78kASWTiLikNT41',
  }),
};

export const SUI_TESTNET_PAYMENT = {
  network: 'Sui Testnet',
  id: 'zkpay1qgzszpzv0zk6cgx7rfl2e0x2whs0w6pe7vkz99985mxwp98a9qejqqhfnt0zvemss5sg7lzvfnu00myzsjahy2qzcu9dcaxmel57mudalv3vhg8aldnuyej34ljuwwmnzq6de3wz984hlm2wqgpzwygayec9g',
  deposit: '0xaf85b3a7ff678ce4703b83a7d50b7dd3828c14495e0d328054170a4c9f94b3d4',
  reader: createSuiFixtureReader({
    chainIdentifier: SUI_TESTNET_CHAIN_ID,
    registryId: '0xde1a7eacbcca75e0f76839f32c2294a7a6cce094fd28332002e99ade26677085',
  }),
};

/** Payments of contracts that zkpay has replaced, so that nobody should pay them any more. */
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
