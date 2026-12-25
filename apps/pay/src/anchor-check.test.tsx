// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { mintId } from '@zkpay/sdk/mint';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { dependencies } from '../package.json' with { type: 'json' };
import {
  SUI_DEST,
  buildActiveSnapshot,
  createSolanaFixtureReader,
  createSuiFixtureReader,
  publishedSolanaElf,
  publishedSuiModule,
  suiGraphqlData,
  withLastByteChanged,
} from '../test/chain-fixtures.ts';
import { PayApp, runPaymentPipeline } from './index.ts';
import { getRpcUrlsForNetwork } from './rpc.ts';

afterEach(() => {
  cleanup();
  localStorage.clear();
  history.replaceState(null, '', '/');
  vi.unstubAllGlobals();
});

const MERCHANT_DEST = '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC';
const DEVNET_GENESIS = 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG';
const SUI_TESTNET_CHAIN_ID = '69WiPg3DAQiwdxfncX6wYQ2siKwAe6L9BZthQea3JNMD';

const CURRENT_CONTRACTS = [
  {
    network: 'Solana devnet',
    id: 'zkpay1qgpszgxwt8d4pq8u93knhnmu4yr3957zuhnv9re87r0mhx2nhkcgjnqr4vsz7xg946m4v4kd6xw0l9ps7k8cmmk8suh58x0uyl3q6r93hg4azt3q8dmgqh7xlh9h49u83gqtjgwthy22tre0pa2mynxfc5vsap58gup64r3frpk3xk6z8usfk6g2rqcvwfnuvrt',
    deposit: 'DifbPD9HSVA3CgPXZZuNJqS75sNkUHP9AsDjiZsJkZPr',
    reader: createSolanaFixtureReader({
      genesisHash: DEVNET_GENESIS,
      programId: '4ArHunTVsxCx2EQuw4nZXJrefKqyB78kASWTiLikNT41',
    }),
  },
  {
    network: 'Sui testnet',
    id: 'zkpay1qgzszpzv0zk6cgx7rfl2e0x2whs0w6pe7vkz99985mxwp98a9qejqqhfnt0zvemss5sg7lzvfnu00myzsjahy2qzcu9dcaxmel57mudalv3vhg8aldnuyej34ljuwwmnzq6de3wz984hlm2wqgpzwygayec9g',
    deposit: '0xaf85b3a7ff678ce4703b83a7d50b7dd3828c14495e0d328054170a4c9f94b3d4',
    reader: createSuiFixtureReader({
      chainIdentifier: SUI_TESTNET_CHAIN_ID,
      registryId: '0xde1a7eacbcca75e0f76839f32c2294a7a6cce094fd28332002e99ade26677085',
    }),
  },
];

const REPLACED_CONTRACTS = [
  {
    network: 'Solana devnet',
    id: 'zkpay1qgpszgxwt8d4pq8u93knhnmu4yr3957zuhnv9re87r0mhx2nhkcgjnqr4vswc26xxx7es7857dfq6wc7ktdkf5yxf7aamxm7zlaxgdl60glf2ffq8dmgqh7xlh9h49u83gqtjgwthy22tre0pa2mynxfc5vsap58gup64r3frpk3xk6z8usfk6g2rqcvwcnxkzd',
    deposit: 'GngubZmus8wPVb2R9aM1QmsVNqxLWnfVTKtQ9GY3qAxy',
    reader: createSolanaFixtureReader({
      genesisHash: DEVNET_GENESIS,
      programId: 'GtuVLcrGGWugFDejqroiX5ZH7TZrH4ngTRwbJ4jQyy3a',
      elf: withLastByteChanged(publishedSolanaElf()),
    }),
  },
  {
    network: 'Sui testnet',
    id: 'zkpay1qgzszpzv0zk6cg9ltfye5mnd5v6x53h56uwf8tlqudd86676z6h4eu9k5v6e0xp08ysg7lzvfnu00myzsjahy2qzcu9dcaxmel57mudalv3vhg8aldnuyej34ljuwwmnzq6de3wz984hlm2wqgpzwyg85ys9k',
    deposit: '0x33ab2c8122963f90cd05d3396a98913154bd787e831623fa53fda6cb4ce1b9fe',
    reader: createSuiFixtureReader({
      chainIdentifier: SUI_TESTNET_CHAIN_ID,
      registryId: '0xbf5a499a6e6da3346a46f4d71c93afe0e35a7d6bda16af5cf0b6a33597982f39',
      module: withLastByteChanged(publishedSuiModule()),
    }),
  },
];

describe('Payment IDs of the deployed testnet contracts', () => {
  it.each(CURRENT_CONTRACTS)(
    'verifies an ID of the current $network contract and computes its deposit address',
    async ({ id, deposit, reader }) => {
      const result = await runPaymentPipeline(id, { apiBaseUrl: null, readerOverride: reader });

      expect(result).toMatchObject({ ok: true, deposit: { address: deposit } });
    },
  );

  it.each(REPLACED_CONTRACTS)(
    'tells the payer not to pay an ID of the replaced $network contract',
    async ({ id, deposit, reader }) => {
      const { container } = render(
        <PayApp
          initialPathname={`/p/${id}`}
          apiBaseUrl={null}
          pipelineOptions={{ readerOverride: reader }}
        />,
      );

      expect(await screen.findByRole('heading', { name: "Don't pay" })).toBeDefined();
      expect(container.textContent).toContain("This link doesn't use the zkpay contract. Don't pay.");
      expect(container.querySelectorAll('[data-pay-control], .zk-qr-card')).toHaveLength(0);
      expect(container.textContent).not.toContain(deposit);
    },
  );

  it.each(REPLACED_CONTRACTS)(
    'names the reason in the read-only record of an ID of the replaced $network contract',
    async ({ id, deposit, reader }) => {
      const { container } = render(
        <PayApp
          initialPathname={`/x/${id}`}
          apiBaseUrl={null}
          pipelineOptions={{ readerOverride: reader }}
        />,
      );

      expect(await screen.findByText(/\(code-mismatch\)\. Payment controls are disabled/)).toBeDefined();
      expect(container.textContent).not.toContain(deposit);
    },
  );
});

describe('Sui anchor check over GraphQL', () => {
  const mintSuiId = async (): Promise<string> => {
    const { id } = await mintId(
      { network: 'sui:mainnet', asset: 'USDC', amount: 25_000_000n },
      { destination: SUI_DEST, snapshot: buildActiveSnapshot() },
    );
    return id;
  };
  const stubSuiGraphql = (options?: { readonly publishTransactionPruned: boolean }): void => {
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) =>
      Promise.resolve(Response.json({ data: suiGraphqlData(init.body as string, options) })),
    );
  };

  it('verifies the package from the publish transaction that the GraphQL endpoint returns', async () => {
    stubSuiGraphql();

    const result = await runPaymentPipeline(await mintSuiId(), { apiBaseUrl: null });

    expect(result.ok).toBe(true);
  });

  it('stops the payer when the second source returns another package', async () => {
    const [first, second] = ['https://sui-a.example.test/graphql', 'https://sui-b.example.test/rpc'];
    vi.stubGlobal('fetch', (url: string, init: RequestInit) =>
      Promise.resolve(
        Response.json({
          data: suiGraphqlData(
            init.body as string,
            url === second ? { module: withLastByteChanged(publishedSuiModule()) } : {},
          ),
        }),
      ),
    );

    const result = await runPaymentPipeline(await mintSuiId(), {
      apiBaseUrl: null,
      rpcOverrideUrls: { 'sui:mainnet': [first, second] },
    });

    expect(result).toMatchObject({
      ok: false,
      stop: { kind: 'mismatch', hosts: ['sui-a.example.test', 'sui-b.example.test'] },
    });
  });

  it('still compares two sources after the payer chose one', async () => {
    const chosen = 'https://sui.example.test/graphql';
    let isDefaultDown = true;
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
      if (url !== chosen && isDefaultDown) return Promise.reject(new TypeError('Failed to fetch'));
      const options = url === chosen ? {} : { module: withLastByteChanged(publishedSuiModule()) };
      return Promise.resolve(Response.json({ data: suiGraphqlData(init.body as string, options) }));
    });
    const { container } = render(<PayApp initialPathname={`/p/${await mintSuiId()}`} apiBaseUrl={null} />);
    const changeSource = await screen.findByRole('button', { name: 'Change network source' });
    isDefaultDown = false;

    fireEvent.click(changeSource);
    fireEvent.change(screen.getByLabelText('Custom RPC URL'), { target: { value: chosen } });
    fireEvent.click(screen.getByRole('button', { name: 'Use custom RPC' }));

    expect(await screen.findByRole('heading', { name: /Don't pay/ })).toBeDefined();
    expect(container.querySelectorAll('[data-pay-control], .zk-qr-card')).toHaveLength(0);
  });

  it('asks for another network source when the endpoint has no publish transaction', async () => {
    stubSuiGraphql({ publishTransactionPruned: true });

    const { container } = render(<PayApp initialPathname={`/p/${await mintSuiId()}`} apiBaseUrl={null} />);

    expect(await screen.findByText("Can't reach the Sui network right now.")).toBeDefined();
    expect(screen.getByRole('button', { name: 'Change network source' })).toBeDefined();
    expect(container.querySelectorAll('[data-pay-control], .zk-qr-card')).toHaveLength(0);
  });
});

describe('Network sources', () => {
  it('offers only GraphQL endpoints as the default Sui sources', () => {
    expect(getRpcUrlsForNetwork('sui:mainnet')).toEqual(['https://graphql.mainnet.sui.io/graphql']);
    expect(getRpcUrlsForNetwork('sui:testnet')).toEqual(['https://graphql.testnet.sui.io/graphql']);
  });

  it('asks a source that the payer chose only about the network it was chosen for', async () => {
    const chosen = 'https://base-sepolia.example.test';
    const asked: string[] = [];
    vi.stubGlobal('fetch', (url: string) => {
      asked.push(url);
      return Promise.reject(new TypeError('Failed to fetch'));
    });
    const { id } = await mintId(
      { network: 'eip155:84532', asset: 'USDC', amount: 25_000_000n },
      { destination: MERCHANT_DEST },
    );
    history.replaceState(null, '', `/p/${id}`);
    render(<PayApp apiBaseUrl={null} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Change network source' }));
    fireEvent.change(screen.getByLabelText('Custom RPC URL'), { target: { value: chosen } });
    fireEvent.click(screen.getByRole('button', { name: 'Use custom RPC' }));
    await waitFor(() => {
      expect(asked).toContain(chosen);
    });

    asked.length = 0;
    history.replaceState(null, '', '/new');
    fireEvent.popState(window);
    fireEvent.change(screen.getByLabelText('Network'), { target: { value: 'eip155:11155111' } });
    fireEvent.change(screen.getByLabelText('Your address'), { target: { value: MERCHANT_DEST } });
    fireEvent.click(screen.getByRole('button', { name: 'Create payment link' }));
    await waitFor(() => {
      expect(asked).not.toEqual([]);
    });

    expect(asked).not.toContain(chosen);
  });

  it('skips a saved public Sui fullnode and keeps the other saved Sui sources', () => {
    localStorage.setItem(
      'zkpay.customRpcs.v2',
      JSON.stringify({
        'sui:testnet': ['https://fullnode.testnet.sui.io:443', 'https://sui.example.test/rpc'],
      }),
    );

    expect(getRpcUrlsForNetwork('sui:testnet')).toEqual([
      'https://sui.example.test/rpc',
      'https://graphql.testnet.sui.io/graphql',
    ]);
  });

  it('skips a saved source that the readers refuse', () => {
    const [firstDefault] = getRpcUrlsForNetwork('eip155:8453');
    localStorage.setItem(
      'zkpay.customRpcs.v2',
      JSON.stringify({ 'eip155:8453': ['https://user:pass@rpc.example.test', 'https://rpc.example.test'] }),
    );

    expect(getRpcUrlsForNetwork('eip155:8453').slice(0, 2)).toEqual([
      'https://rpc.example.test',
      firstDefault,
    ]);
  });
});

describe('Recovery command', () => {
  it('pins the CLI to the installed SDK release and names a gRPC fullnode for a Sui sweep', async () => {
    const [, sui] = CURRENT_CONTRACTS;
    if (sui === undefined) throw new Error('missing Sui fixture');

    render(
      <PayApp
        initialPathname={`/x/${sui.id}`}
        initialHash="#area=forward"
        apiBaseUrl={null}
        pipelineOptions={{ readerOverride: sui.reader }}
      />,
    );

    expect(await screen.findByText(/^npx zkpay-recover/)).toHaveProperty(
      'textContent',
      `npx zkpay-recover@${dependencies['@zkpay/sdk']} sweep ${sui.id} --rpc https://fullnode.testnet.sui.io:443 --key env:SWEEPER_KEY`,
    );
  });
});
