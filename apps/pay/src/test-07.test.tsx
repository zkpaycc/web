// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  CORE_TERM_TAGS,
  FAMILY_CODES,
  decodeId,
  encodeId,
  type Eip155Reader,
  type SolanaAccountInfo,
  type SolanaReader,
  type SuiReader,
} from '@zkpay/core';
import { eip155Adapter, schemeConstants as evmSchemeConstants } from '@zkpay/family-evm';
import {
  BPF_LOADER_UPGRADEABLE_ID,
  SYSTEM_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  decodeSolanaPubkeyRaw,
  schemeConstants as solanaSchemeConstants,
} from '@zkpay/family-solana';
import {
  parseSuiAddress,
  patchMoveModuleSelfAddress,
  schemeConstants as suiSchemeConstants,
  suiAdapter,
} from '@zkpay/family-sui';
import { buildImmutablePublishTx } from '@zkpay/family-sui/sweep';
import { createUiStrings } from '@zkpay/i18n';
import { getSnapshot, type Snapshot } from '@zkpay/registry';
import { mintId } from '@zkpay/sdk';
import { PaymentQR, UiProvider } from '@zkpay/ui';
import jsQR from 'jsqr';
import { encode as encodeQr } from 'uqr';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CreateScreen,
  PayApp,
  buildPaymentOgMetadata,
  classifyTxHash,
  handlePaymentPreviewMiddleware,
  injectOgTagsIntoHtml,
  lookupTransaction,
  runPaymentPipeline,
} from './index.ts';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const MERCHANT_DEST = '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC';
const ALT_DEST = '0x90F79bf6EB2c4f870365E785982E1f101E93b906';
const SOL_MAINNET_GENESIS = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d';
const SOL_PROGRAM_ID = '7zkPay11111111111111111111111111111111111111';
const SOL_PROGRAM_DATA_ID = 'BPFLoaderUpgradeab1e11111111111111111111112';
const SOL_DEST = 'GthHv5Dkk15SvJVU1uPhChJDwSEQKpqkqzkgNouJQC2m';
const SUI_MAINNET_CHAIN_ID = '4btiuiMPvEENsttpZC7CZ53DruC3MAgfznDbASZ7DR6S';
const SUI_PACKAGE_ID = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const SUI_REGISTRY_ID = '0x1111111111111111111111111111111111111111111111111111111111111111';
const SUI_DEST = '0x000000000000000000000000000000000000000000000000000000000000000d';

function buildActiveLaunchSnapshot(): Snapshot {
  const snap = structuredClone(getSnapshot());
  const evmC = evmSchemeConstants();
  for (const dep of snap.schemeDeployments) {
    if (dep.caip2 === 'eip155:8453' && dep.scheme === 'eip155/1') {
      dep.status = 'active';
      dep.anchor = evmC.factory;
      dep.treasury = evmC.treasury;
    }
    if (dep.caip2 === 'eip155:1' && dep.scheme === 'eip155/1') {
      dep.status = 'active';
      dep.anchor = evmC.factory;
      dep.treasury = evmC.treasury;
    }
  }
  const addOrActivate = (
    caip2: string,
    scheme: string,
    anchor: string,
    treasury: string,
  ): void => {
    const existing = snap.schemeDeployments.find((d) => d.caip2 === caip2 && d.scheme === scheme);
    if (existing !== undefined) {
      existing.status = 'active';
      existing.anchor = anchor;
      existing.treasury = treasury;
    } else {
      snap.schemeDeployments.push({
        caip2,
        scheme,
        status: 'active',
        anchor,
        treasury,
        deployTx: '0x0',
        deployBlock: 1,
      });
    }
  };
  addOrActivate(
    'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp',
    'solana/1',
    SOL_PROGRAM_ID,
    solanaSchemeConstants().treasury,
  );
  addOrActivate('sui:mainnet', 'sui/1', SUI_REGISTRY_ID, suiSchemeConstants().treasury);
  return snap;
}

const ACTIVE_SNAPSHOT = buildActiveLaunchSnapshot();

function loadSolanaFixtureProgramData(authorityOption: 0 | 1 = 0): {
  readonly programAccountData: Uint8Array;
  readonly programDataBytes: Uint8Array;
} {
  const elfPath = path.resolve(
    import.meta.dirname,
    '../test/fixtures/zkpay.so',
  );
  const committedElf = Uint8Array.from(fs.readFileSync(elfPath));
  const programAccountData = new Uint8Array(36);
  new DataView(programAccountData.buffer).setUint32(0, 2, true);
  programAccountData.set(decodeSolanaPubkeyRaw(SOL_PROGRAM_DATA_ID), 4);

  const programDataBytes = new Uint8Array(45 + committedElf.length);
  new DataView(programDataBytes.buffer).setUint32(0, 3, true);
  new DataView(programDataBytes.buffer).setBigUint64(4, 123_456_789n, true);
  programDataBytes[12] = authorityOption;
  programDataBytes.set(committedElf, 45);
  return { programAccountData, programDataBytes };
}

function loadPatchedSuiModule(): Uint8Array {
  const tx = buildImmutablePublishTx(SUI_DEST);
  const publishCmd = tx.getData().commands.find((cmd) => cmd.$kind === 'Publish');
  const modB64 = publishCmd?.$kind === 'Publish' ? publishCmd.Publish.modules[0] : undefined;
  if (modB64 === undefined) {
    throw new Error('Failed to load committed sui/1 module bytes from @zkpay/family-sui/sweep');
  }
  const rawModBin = atob(modB64);
  const rawModBytes = Uint8Array.from(rawModBin, (ch) => ch.charCodeAt(0));
  return patchMoveModuleSelfAddress(rawModBytes, parseSuiAddress(SUI_PACKAGE_ID));
}

function decodeQrIndependently(payload: string, ecc: 'M' | 'H'): {
  readonly version: number;
  readonly decoded: string;
} {
  const qr = encodeQr(payload, { ecc, border: 4 });
  const scale = 4;
  const dim = qr.size * scale;
  const rgba = new Uint8ClampedArray(dim * dim * 4);
  for (let y = 0; y < qr.size; y += 1) {
    const row = qr.data[y];
    for (let x = 0; x < qr.size; x += 1) {
      const dark = row?.[x] === true;
      const v = dark ? 0 : 255;
      for (let dy = 0; dy < scale; dy += 1) {
        for (let dx = 0; dx < scale; dx += 1) {
          const px = ((y * scale + dy) * dim + (x * scale + dx)) * 4;
          rgba[px] = v;
          rgba[px + 1] = v;
          rgba[px + 2] = v;
          rgba[px + 3] = 255;
        }
      }
    }
  }
  const result = jsQR(rgba, dim, dim);
  expect(result, `jsQR failed to decode payload (len=${String(payload.length)}, ecc=${ecc})`).not.toBeNull();
  return { version: qr.version, decoded: result?.data ?? '' };
}

function hexBytes(hex: string): Uint8Array {
  const clean = hex.replace(/^0x/i, '');
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

describe('TEST-07: RPC-failure graceful degradation across EVM, Solana, and Sui', () => {
  it('EVM: all RPCs failing keeps decoded terms visible, gates address reveal, and exposes RpcPicker', async () => {
    const minted = await mintId(
      { network: 'eip155:8453', asset: 'USDC', amount: '25.00' },
      { destination: MERCHANT_DEST, snapshot: ACTIVE_SNAPSHOT },
    );

    const deadReader: Eip155Reader = {
      getCode: vi.fn().mockRejectedValue(new Error('ECONNREFUSED')),
      getBalance: vi.fn().mockRejectedValue(new Error('ECONNREFUSED')),
      call: vi.fn().mockRejectedValue(new Error('ECONNREFUSED')),
    };

    const { container } = render(
      <PayApp
        initialPathname={`/p/${minted.id}`}
        apiBaseUrl={null}
        pipelineOptions={{
          apiBaseUrl: null,
          readerOverride: deadReader,
          crossCheckReaderOverride: deadReader,
        }}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/Can't reach the Base network right now/)).toBeDefined();
    });
    expect(screen.getByText(/Send 25\.00 USDC/)).toBeDefined();
    expect(screen.getByRole('button', { name: 'Show the address anyway' })).toBeDefined();
    expect(container.querySelectorAll('.g--marked').length).toBe(0);

    fireEvent.click(screen.getByRole('button', { name: 'Change network source' }));
    expect(screen.getByText('Network source for Base')).toBeDefined();
  });

  it('EVM: disagreeing factory RPC triggers Mismatch StopScreen naming both hosts with ZERO pay controls', async () => {
    const minted = await mintId(
      { network: 'eip155:8453', asset: 'USDC', amount: '25.00' },
      { destination: MERCHANT_DEST, snapshot: ACTIVE_SNAPSHOT },
    );

    const goodReader: Eip155Reader = {
      getCode: vi.fn().mockResolvedValue(new Uint8Array([0x60])),
      getBalance: vi.fn().mockResolvedValue(0n),
      call: vi.fn().mockResolvedValue(Uint8Array.from([0x01])),
    };
    const lyingFactoryReader: Eip155Reader = {
      getCode: vi.fn().mockResolvedValue(new Uint8Array([0x60])),
      getBalance: vi.fn().mockResolvedValue(0n),
      call: vi.fn().mockResolvedValue(
        hexBytes('0x000000000000000000000000000000000000000000000000000000000000dead'),
      ),
    };

    const { container } = render(
      <PayApp
        initialPathname={`/p/${minted.id}`}
        apiBaseUrl={null}
        pipelineOptions={{
          apiBaseUrl: null,
          rpcOverrideUrls: ['https://rpc-primary.example.test', 'https://rpc-lying.example.test'],
          readerOverride: goodReader,
          crossCheckReaderOverride: lyingFactoryReader,
        }}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeDefined();
    });
    const alertText = screen.getByRole('alert').textContent;
    expect(alertText).toContain('rpc-primary.example.test');
    expect(alertText).toContain('rpc-lying.example.test');
    expect(container.querySelectorAll('[data-pay-control]').length).toBe(0);
    expect(container.textContent).not.toContain(minted.deposit.address);
  });

  it('Solana: all RPCs down keeps decoded terms visible with RpcPicker; disagreeing/upgradeable anchor blocks pay controls', async () => {
    const minted = await mintId(
      { network: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp', asset: 'USDC', amount: '25.00' },
      { destination: SOL_DEST, snapshot: ACTIVE_SNAPSHOT },
    );

    const deadSolReader: SolanaReader = {
      getGenesisHash: vi.fn().mockRejectedValue(new Error('503 Unavailable')),
      getAccountInfo: vi.fn().mockRejectedValue(new Error('503 Unavailable')),
      getBalance: vi.fn().mockRejectedValue(new Error('503 Unavailable')),
      getTokenAccountBalance: vi.fn().mockRejectedValue(new Error('503 Unavailable')),
      getSignaturesForAddress: vi.fn().mockRejectedValue(new Error('503 Unavailable')),
    };

    const { container: c1, unmount: u1 } = render(
      <PayApp
        initialPathname={`/p/${minted.id}`}
        apiBaseUrl={null}
        pipelineOptions={{ apiBaseUrl: null, readerOverride: deadSolReader }}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/Can't reach the Solana network right now/)).toBeDefined();
    });
    expect(screen.getByText(/Pay 25\.00 USDC on Solana/)).toBeDefined();
    expect(screen.getByRole('button', { name: 'Change network source' })).toBeDefined();
    expect(c1.querySelectorAll('[data-pay-control]').length).toBe(0);
    u1();

    // Disagreeing second Solana RPC (primary immutable, secondary reports upgradeable authority)
    const { programAccountData, programDataBytes: immutableData } = loadSolanaFixtureProgramData(0);
    const { programDataBytes: mutableData } = loadSolanaFixtureProgramData(1);

    const makeAnchorReader = (progData: Uint8Array): SolanaReader => ({
      getGenesisHash: vi.fn().mockResolvedValue(SOL_MAINNET_GENESIS),
      getAccountInfo: vi.fn().mockImplementation((addr: string): Promise<SolanaAccountInfo | null> => {
        if (addr === SOL_PROGRAM_ID) {
          return Promise.resolve({
            lamports: 1_000_000n,
            owner: BPF_LOADER_UPGRADEABLE_ID,
            executable: true,
            data: programAccountData,
          });
        }
        if (addr === SOL_PROGRAM_DATA_ID) {
          return Promise.resolve({
            lamports: 10_000_000n,
            owner: BPF_LOADER_UPGRADEABLE_ID,
            executable: false,
            data: progData,
          });
        }
        return Promise.resolve(null);
      }),
      getBalance: vi.fn().mockResolvedValue(0n),
      getTokenAccountBalance: vi.fn().mockResolvedValue(null),
      getSignaturesForAddress: vi.fn().mockResolvedValue([]),
    });

    const resDisagree = await runPaymentPipeline(minted.id, {
      apiBaseUrl: null,
      rpcOverrideUrls: ['https://sol-a.example.test', 'https://sol-b.example.test'],
      readerOverride: makeAnchorReader(immutableData),
      crossCheckReaderOverride: makeAnchorReader(mutableData),
    });
    expect(resDisagree.ok).toBe(false);
    if (!resDisagree.ok) {
      expect(resDisagree.stop.kind).toBe('mismatch');
      if (resDisagree.stop.kind === 'mismatch') {
        expect(resDisagree.stop.hosts).toEqual(['sol-a.example.test', 'sol-b.example.test']);
      }
    }

    // Mutable anchor on primary RPC -> anchor_failed stop
    const resUpgradeable = await runPaymentPipeline(minted.id, {
      apiBaseUrl: null,
      readerOverride: makeAnchorReader(mutableData),
    });
    expect(resUpgradeable.ok).toBe(false);
    if (!resUpgradeable.ok) {
      expect(resUpgradeable.stop.kind).toBe('anchor_failed');
    }
  });

  it('Sui: all RPCs down keeps decoded terms visible with RpcPicker; mutable package blocks pay controls', async () => {
    const minted = await mintId(
      { network: 'sui:mainnet', asset: 'USDC', amount: '25.00' },
      { destination: SUI_DEST, snapshot: ACTIVE_SNAPSHOT },
    );

    const deadSuiReader: SuiReader = {
      chainIdentifier: vi.fn().mockRejectedValue(new Error('504 Timeout')),
      getObject: vi.fn().mockRejectedValue(new Error('504 Timeout')),
      getPackage: vi.fn().mockRejectedValue(new Error('504 Timeout')),
      getBalance: vi.fn().mockRejectedValue(new Error('504 Timeout')),
      listCoins: vi.fn().mockRejectedValue(new Error('504 Timeout')),
    };

    const { container, unmount } = render(
      <PayApp
        initialPathname={`/p/${minted.id}`}
        apiBaseUrl={null}
        pipelineOptions={{ apiBaseUrl: null, readerOverride: deadSuiReader }}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/Can't reach the Sui network right now/)).toBeDefined();
    });
    expect(screen.getByText(/Pay 25\.00 USDC on Sui/)).toBeDefined();
    expect(container.querySelectorAll('[data-pay-control]').length).toBe(0);
    unmount();

    const patchedModule = loadPatchedSuiModule();
    const mutableSuiReader: SuiReader = {
      chainIdentifier: vi.fn().mockResolvedValue(SUI_MAINNET_CHAIN_ID),
      getObject: vi.fn().mockResolvedValue({
        objectId: SUI_REGISTRY_ID,
        type: `${SUI_PACKAGE_ID}::deposit::Registry`,
        content: { ownerType: 'Shared' },
      }),
      getPackage: vi.fn().mockResolvedValue({
        packageId: SUI_PACKAGE_ID,
        modules: { deposit: patchedModule },
        upgradeCapId: '0x9999999999999999999999999999999999999999999999999999999999999999',
      }),
      getBalance: vi.fn().mockResolvedValue({
        totalBalance: 0n,
        coinObjectsBalance: 0n,
        addressBalance: 0n,
      }),
      listCoins: vi.fn().mockResolvedValue([]),
    };

    const resMutable = await runPaymentPipeline(minted.id, {
      apiBaseUrl: null,
      readerOverride: mutableSuiReader,
    });
    expect(resMutable.ok).toBe(false);
    if (!resMutable.ok) {
      expect(resMutable.stop.kind).toBe('anchor_failed');
    }
  });
});

describe('TEST-07: Recipient-trust, custom tokens, destination checks, zero-address, lookalike & scam-check banner', () => {
  it('renders unlisted custom ERC-20 token as Unknown token with atomic units and inline contract address', async () => {
    const customToken = '0x1111111111111111111111111111111111111111';
    const minted = await mintId(
      {
        network: 'eip155:8453',
        asset: { address: customToken, decimals: 6 },
        amount: '42',
      },
      { destination: MERCHANT_DEST, snapshot: ACTIVE_SNAPSHOT },
    );

    const reader: Eip155Reader = {
      getCode: vi.fn().mockResolvedValue(new Uint8Array(0)),
      getBalance: vi.fn().mockResolvedValue(0n),
      call: vi.fn().mockImplementation((params: { stateOverride?: unknown }) =>
        Promise.resolve(
          params.stateOverride !== undefined
            ? Uint8Array.from([0x01])
            : new Uint8Array(32),
        ),
      ),
    };

    render(
      <PayApp
        initialPathname={`/p/${minted.id}`}
        apiBaseUrl={null}
        pipelineOptions={{
          apiBaseUrl: null,
          readerOverride: reader,
          crossCheckReaderOverride: reader,
        }}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/Unknown token on Base/)).toBeDefined();
    });
    expect(screen.getByText(/Send 42,000,000 base units \(unknown decimals\)/)).toBeDefined();
    expect(screen.getByText('(42000000)')).toBeDefined();
    expect(screen.getByText('0x1111...1111')).toBeDefined();
  });

  it('notes Destination not checked in PaymentDetailsDrawer when eth_call state override fails, and renders lookalike warning copy', async () => {
    const minted = await mintId(
      { network: 'eip155:8453', asset: 'USDC', amount: '25.00' },
      { destination: MERCHANT_DEST, snapshot: ACTIVE_SNAPSHOT },
    );

    const noOverrideReader: Eip155Reader = {
      getCode: vi.fn().mockResolvedValue(new Uint8Array(0)),
      getBalance: vi.fn().mockResolvedValue(0n),
      call: vi.fn().mockImplementation((params: { stateOverride?: unknown }) => {
        if (params.stateOverride !== undefined) {
          return Promise.reject(new Error('stateOverride not supported'));
        }
        return Promise.resolve(new Uint8Array(32));
      }),
    };

    render(
      <PayApp
        initialPathname={`/p/${minted.id}`}
        apiBaseUrl={null}
        pipelineOptions={{
          apiBaseUrl: null,
          readerOverride: noOverrideReader,
          crossCheckReaderOverride: noOverrideReader,
        }}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/looks similar to one you used before, stop/)).toBeDefined();
    });
    const detailBtns = screen.getAllByRole('button', { name: 'Payment details' });
    if (detailBtns[0] !== undefined) fireEvent.click(detailBtns[0]);
    expect(screen.getByText('Destination not checked (RPC unavailable).')).toBeDefined();
  });

  it('fails open silently when GET /v2/risk/destination returns 500 or times out, and skips it offline', async () => {
    const minted = await mintId(
      { network: 'eip155:8453', asset: 'USDC', amount: '25.00' },
      { destination: MERCHANT_DEST, snapshot: ACTIVE_SNAPSHOT },
    );
    const reader: Eip155Reader = {
      getCode: vi.fn().mockResolvedValue(new Uint8Array(0)),
      getBalance: vi.fn().mockResolvedValue(0n),
      call: vi.fn().mockResolvedValue(Uint8Array.from([0x01])),
    };

    const failingRiskFetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/v2/risk/destination')) {
        return Promise.resolve(new Response('Internal Error', { status: 500 }));
      }
      return Promise.resolve(new Response(null, { status: 404 }));
    });

    const { unmount } = render(
      <PayApp
        initialPathname={`/p/${minted.id}`}
        apiBaseUrl="https://api.zkpay.cc"
        pipelineOptions={{
          apiBaseUrl: 'https://api.zkpay.cc',
          fetchFn: failingRiskFetch,
          readerOverride: reader,
          crossCheckReaderOverride: reader,
        }}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/Send 25\.00 USDC/)).toBeDefined();
    });
    expect(screen.queryByText(/Warning: recipient address flagged/)).toBeNull();
    unmount();

    const timeoutRiskFetch = vi.fn().mockRejectedValue(new Error('Timeout'));
    render(
      <PayApp
        initialPathname={`/p/${minted.id}`}
        apiBaseUrl="https://api.zkpay.cc"
        pipelineOptions={{
          apiBaseUrl: 'https://api.zkpay.cc',
          fetchFn: timeoutRiskFetch,
          readerOverride: reader,
          crossCheckReaderOverride: reader,
        }}
      />,
    );
    await waitFor(() => {
      expect(screen.getByText(/Send 25\.00 USDC/)).toBeDefined();
    });
    expect(screen.queryByText(/Warning: recipient address flagged/)).toBeNull();
  });

  it('refuses zero-address destinations across EVM, Solana, and Sui on CreateScreen and flags differing same-family destinations in OrderScreen', async () => {
    const reader: Eip155Reader = {
      getCode: vi.fn().mockResolvedValue(new Uint8Array(0)),
      getBalance: vi.fn().mockResolvedValue(0n),
      call: vi.fn().mockResolvedValue(Uint8Array.from([0x01])),
    };

    const { unmount } = render(
      <UiProvider strings={createUiStrings('en')}>
        <CreateScreen
          isMirrorFragment={false}
          onNavigate={vi.fn()}
          readerOverride={reader}
          snapshotOverride={ACTIVE_SNAPSHOT}
        />
      </UiProvider>,
    );

    // 1. EVM zero address
    fireEvent.change(screen.getByLabelText('Your payout destination address'), {
      target: { value: '0x0000000000000000000000000000000000000000' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Mint payment link locally' }));
    await waitFor(() => {
      expect(screen.getByText(/Zero EVM address|destination_zero_address/i)).toBeDefined();
    });
    expect(screen.queryByText('Payment link ready')).toBeNull();

    // 2. Solana zero pubkey (32 zero bytes = 11111111111111111111111111111111)
    fireEvent.change(screen.getByLabelText('Network'), {
      target: { value: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp' },
    });
    fireEvent.change(screen.getByLabelText('Your payout destination address'), {
      target: { value: SYSTEM_PROGRAM_ID },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Mint payment link locally' }));
    await waitFor(() => {
      expect(screen.getByText(/zero|destination_zero_address/i)).toBeDefined();
    });
    expect(screen.queryByText('Payment link ready')).toBeNull();

    // 3. Sui zero address
    fireEvent.change(screen.getByLabelText('Network'), {
      target: { value: 'sui:mainnet' },
    });
    fireEvent.change(screen.getByLabelText('Your payout destination address'), {
      target: { value: '0x0000000000000000000000000000000000000000000000000000000000000000' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Mint payment link locally' }));
    await waitFor(() => {
      expect(screen.getByText(/zero|destination_zero_address/i)).toBeDefined();
    });
    expect(screen.queryByText('Payment link ready')).toBeNull();
    unmount();

    // 4. OrderScreen flags same-family option paying a different destination
    const id1 = await mintId(
      { network: 'eip155:8453', asset: 'USDC', amount: '25.00' },
      { destination: MERCHANT_DEST, snapshot: ACTIVE_SNAPSHOT },
    );
    const id2 = await mintId(
      { network: 'eip155:1', asset: 'USDC', amount: '25.00' },
      { destination: ALT_DEST, snapshot: ACTIVE_SNAPSHOT },
    );

    render(<PayApp initialPathname="/o" initialHash={`#${id1.id},${id2.id}`} apiBaseUrl={null} />);
    expect(screen.getByText(/This option pays a different recipient/)).toBeDefined();
    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(2);
    expect(radios[1]?.getAttribute('aria-checked')).toBe('false');
  });
});

describe('TEST-07: QR version, error-correction bounds, and independent decode per family (eip155, solana, sui)', () => {
  it('independently decodes longest payment requests per family with jsQR and asserts QR version/ECC bounds', async () => {
    const evmMax = encodeId({
      family: FAMILY_CODES.eip155,
      scheme: 1,
      networkRef: hexBytes('0x2105'),
      anchor: evmSchemeConstants().factoryBytes,
      destination: hexBytes(MERCHANT_DEST),
      nonce: new Uint8Array(16).fill(0xab),
      terms: [
        { tag: CORE_TERM_TAGS.asset, value: hexBytes('0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913') },
        { tag: CORE_TERM_TAGS.amount, value: new Uint8Array(32).fill(0xff) },
      ],
    });
    const evmDec = decodeId(evmMax);
    const evmAnchor = await eip155Adapter.checkAnchor(evmDec);
    expect(evmAnchor.status).toBe('verified');
    if (evmAnchor.status !== 'verified') return;
    const evmDep = await eip155Adapter.deriveDeposit(evmDec, evmAnchor.anchor);
    const evmReq = eip155Adapter.paymentRequest(evmDec, evmDep);
    expect(evmReq.kind).toBe('uri');
    if (evmReq.kind === 'uri') {
      const uriDecoded = decodeQrIndependently(evmReq.uri, 'M');
      expect(uriDecoded.decoded).toBe(evmReq.uri);
      expect(uriDecoded.version).toBeLessThanOrEqual(12);
    }
    const evmAddrDecoded = decodeQrIndependently(evmDep.address, 'H');
    expect(evmAddrDecoded.decoded).toBe(evmDep.address);
    expect(evmAddrDecoded.version).toBeLessThanOrEqual(6);

    // Solana bare address (ECC H <= V6) and hosted V6 Transaction Request URL (ECC M <= V6)
    const solMinted = await mintId(
      { network: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp', asset: 'USDC', amount: '25.00' },
      { destination: SOL_DEST, snapshot: ACTIVE_SNAPSHOT },
    );
    const solAddrDecoded = decodeQrIndependently(solMinted.deposit.address, 'H');
    expect(solAddrDecoded.decoded).toBe(solMinted.deposit.address);
    expect(solAddrDecoded.version).toBeLessThanOrEqual(6);

    const solTxReqUrl = `solana:https://pay.zkpay.cc/api/solana/tx/${solMinted.id}`;
    const solTxDecoded = decodeQrIndependently(solTxReqUrl, 'M');
    expect(solTxDecoded.decoded).toBe(solTxReqUrl);
    expect(solTxDecoded.version).toBeLessThanOrEqual(14);

    // Sui bare address (ECC H <= V8) and sui:pay URI (ECC M <= V14, zero registry=)
    const suiMinted = await mintId(
      { network: 'sui:mainnet', asset: 'USDC', amount: '999999999999' },
      { destination: SUI_DEST, snapshot: ACTIVE_SNAPSHOT },
    );
    const suiAddrDecoded = decodeQrIndependently(suiMinted.deposit.address, 'H');
    expect(suiAddrDecoded.decoded).toBe(suiMinted.deposit.address);
    expect(suiAddrDecoded.version).toBeLessThanOrEqual(8);

    const suiReq = suiAdapter.paymentRequest(decodeId(suiMinted.id), suiMinted.deposit);
    expect(suiReq.kind).toBe('uri');
    if (suiReq.kind === 'uri') {
      expect(suiReq.uri).not.toContain('registry=');
      const suiUriDecoded = decodeQrIndependently(suiReq.uri, 'M');
      expect(suiUriDecoded.decoded).toBe(suiReq.uri);
      expect(suiUriDecoded.version).toBeLessThanOrEqual(14);
    }

    // Verify rendered PaymentQR DOM attributes match ECC & version bounds
    const { container } = render(
      <UiProvider strings={createUiStrings('en')}>
        <PaymentQR
          request={solTxReqUrl}
          kind="uri"
          fallbackAddress={solMinted.deposit.address}
          caption="Solana hosted Transaction Request"
          networkName="Solana"
        />
      </UiProvider>,
    );
    const card = container.querySelector('.zk-qr-card');
    expect(card?.getAttribute('data-qr-ecc')).toBe('M');
    expect(Number(card?.getAttribute('data-qr-version'))).toBeLessThanOrEqual(14);
  });
});

describe('PAY-10 & TEST-07: Problem Solver & TxID lookup across EVM, Solana, and Sui', () => {
  const EVM_TX = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
  const SOL_TX = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d';
  const SUI_TX = 'GJjJyTNBpXZyrEDVS3M4jUgUGHEHBHZGmmnc3YHaoCC5';
  const BASE_USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
  const DEPOSIT_EVM = '0x9F3a6c1e5B7D2048aA61c3f09E4D7B12AA61C3F0';

  it('classifies EVM, Solana, and Sui tx hashes cleanly', () => {
    expect(classifyTxHash(EVM_TX)).toBe('eip155');
    expect(classifyTxHash(SOL_TX)).toBe('solana');
    expect(classifyTxHash(SUI_TX)).toBe('sui');
    expect(classifyTxHash('not-a-hash')).toBeNull();
  });

  it('inspects EVM tx states: matched, failed, wrong_network, wrong_asset, wrong_address, rpc_error, and online API enrichment (zero API offline)', async () => {
    const expected = {
      id: 'zkpay1example',
      family: 'eip155' as const,
      caip2: 'eip155:8453',
      networkName: 'Base',
      testnet: false,
      depositAddress: DEPOSIT_EVM,
      destinationAddress: MERCHANT_DEST,
      expectedAssetContract: BASE_USDC,
      expectedSymbol: 'USDC',
    };

    const topicToDeposit = `0x000000000000000000000000${DEPOSIT_EVM.slice(2).toLowerCase()}`;
    const topicToOther = '0x0000000000000000000000001234567890123456789012345678901234567890';
    const transferTopic =
      '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';

    // 1. Confirmed match + hosted API enrichment
    const matchedFetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.includes('/v2/transfers')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: [
                {
                  network: 'eip155:8453',
                  tx_hash: EVM_TX,
                  source: '0',
                  asset: `eip155:8453/erc20:${BASE_USDC}`,
                  amount: '1',
                  status: 'confirmed',
                  payment: null,
                },
                {
                  network: 'eip155:8453',
                  tx_hash: EVM_TX,
                  source: '1',
                  asset: `eip155:8453/erc20:${BASE_USDC}`,
                  amount: '1',
                  status: 'confirmed',
                  payment: { ref: '7W301-Z651K', status: 'paid', network: 'eip155:8453' },
                },
              ],
            }),
            { status: 200 },
          ),
        );
      }
      const body = JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as { method: string };
      if (body.method === 'eth_getTransactionByHash') {
        return Promise.resolve(
          new Response(JSON.stringify({ result: { to: BASE_USDC, value: '0x0', blockNumber: '0x10' } }), { status: 200 }),
        );
      }
      if (body.method === 'eth_getTransactionReceipt') {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              result: {
                status: '0x1',
                blockNumber: '0x10',
                logs: [{ address: BASE_USDC, topics: [transferTopic, topicToOther, topicToDeposit], data: '0x01' }],
              },
            }),
            { status: 200 },
          ),
        );
      }
      return Promise.resolve(new Response(JSON.stringify({ result: '0x20' }), { status: 200 }));
    });

    const matched = await lookupTransaction(EVM_TX, {
      expected,
      apiBaseUrl: 'https://api.zkpay.cc',
      rpcOverrideUrls: { 'eip155:8453': ['https://base-rpc.test'] },
      fetchFn: matchedFetch,
    });
    expect(matched.status).toBe('matched');
    expect(matched.apiEnrichment).toEqual({ paymentRef: '7W301-Z651K', status: 'paid' });

    // 2. Wrong network (sent to deposit on Ethereum instead of Base, zero zkpay API calls when offline)
    const wrongNetFetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      expect(url).not.toContain('zkpay.cc');
      const body = JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as { method: string };
      if (url.includes('base-rpc.test')) {
        return Promise.resolve(new Response(JSON.stringify({ result: null }), { status: 200 }));
      }
      if (body.method === 'eth_getTransactionByHash') {
        return Promise.resolve(
          new Response(JSON.stringify({ result: { to: DEPOSIT_EVM, value: '0x100', blockNumber: '0x10' } }), { status: 200 }),
        );
      }
      if (body.method === 'eth_getTransactionReceipt') {
        return Promise.resolve(
          new Response(JSON.stringify({ result: { status: '0x1', blockNumber: '0x10', logs: [] } }), { status: 200 }),
        );
      }
      return Promise.resolve(new Response(JSON.stringify({ result: '0x20' }), { status: 200 }));
    });

    const wrongNet = await lookupTransaction(EVM_TX, {
      expected,
      apiBaseUrl: null,
      rpcOverrideUrls: {
        'eip155:8453': ['https://base-rpc.test'],
        'eip155:1': ['https://eth-rpc.test'],
      },
      fetchFn: wrongNetFetch,
    });
    expect(wrongNet.status).toBe('wrong_network');
    expect(wrongNet.foundNetworkCaip2).toBe('eip155:1');
    expect(wrongNet.explanation.toLowerCase()).not.toContain('safe');

    // 3. Failed tx (status 0x0)
    const failedFetch = vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
      const body = JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as { method: string };
      if (body.method === 'eth_getTransactionByHash') {
        return Promise.resolve(new Response(JSON.stringify({ result: { to: BASE_USDC, value: '0x0' } }), { status: 200 }));
      }
      if (body.method === 'eth_getTransactionReceipt') {
        return Promise.resolve(new Response(JSON.stringify({ result: { status: '0x0', blockNumber: '0x10', logs: [] } }), { status: 200 }));
      }
      return Promise.resolve(new Response(JSON.stringify({ result: '0x20' }), { status: 200 }));
    });
    const failed = await lookupTransaction(EVM_TX, {
      expected,
      apiBaseUrl: null,
      rpcOverrideUrls: { 'eip155:8453': ['https://base-rpc.test'] },
      fetchFn: failedFetch,
    });
    expect(failed.status).toBe('failed');
    expect(failed.explanation).toContain("didn't leave your wallet");

    // 4. Wrong asset (different ERC-20 contract to deposit)
    const wrongAssetFetch = vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
      const body = JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as { method: string };
      if (body.method === 'eth_getTransactionByHash') {
        return Promise.resolve(new Response(JSON.stringify({ result: { to: '0x50c5725949a6f0c72e6c4a641f24049a917db0cb', value: '0x0' } }), { status: 200 }));
      }
      if (body.method === 'eth_getTransactionReceipt') {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              result: {
                status: '0x1',
                blockNumber: '0x10',
                logs: [
                  {
                    address: '0x50c5725949a6f0c72e6c4a641f24049a917db0cb',
                    topics: [transferTopic, topicToOther, topicToDeposit],
                    data: '0x01',
                  },
                ],
              },
            }),
            { status: 200 },
          ),
        );
      }
      return Promise.resolve(new Response(JSON.stringify({ result: '0x20' }), { status: 200 }));
    });
    const wrongAsset = await lookupTransaction(EVM_TX, {
      expected,
      apiBaseUrl: null,
      rpcOverrideUrls: { 'eip155:8453': ['https://base-rpc.test'] },
      fetchFn: wrongAssetFetch,
    });
    expect(wrongAsset.status).toBe('wrong_asset');

    // 5. Wrong address
    const wrongAddrFetch = vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
      const body = JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as { method: string };
      if (body.method === 'eth_getTransactionByHash') {
        return Promise.resolve(new Response(JSON.stringify({ result: { to: '0x1234567890123456789012345678901234567890', value: '0x10' } }), { status: 200 }));
      }
      if (body.method === 'eth_getTransactionReceipt') {
        return Promise.resolve(new Response(JSON.stringify({ result: { status: '0x1', blockNumber: '0x10', logs: [] } }), { status: 200 }));
      }
      return Promise.resolve(new Response(JSON.stringify({ result: '0x20' }), { status: 200 }));
    });
    const wrongAddr = await lookupTransaction(EVM_TX, {
      expected,
      apiBaseUrl: null,
      rpcOverrideUrls: { 'eip155:8453': ['https://base-rpc.test'] },
      fetchFn: wrongAddrFetch,
    });
    expect(wrongAddr.status).toBe('wrong_address');
    expect(wrongAddr.explanation).toContain("zkpay can't move it");

    // 6. All RPCs unreachable -> rpc_error
    const rpcErr = await lookupTransaction(EVM_TX, {
      expected,
      apiBaseUrl: null,
      rpcOverrideUrls: {
        'eip155:8453': ['https://down-1.test'],
        'eip155:1': ['https://down-2.test'],
        'eip155:56': ['https://down-3.test'],
        'eip155:11155111': ['https://down-4.test'],
        'eip155:84532': ['https://down-5.test'],
        'eip155:97': ['https://down-6.test'],
      },
      fetchFn: vi.fn().mockRejectedValue(new Error('network down')),
    });
    expect(rpcErr.status).toBe('rpc_error');
    expect(rpcErr.rpcReachable).toBe(false);
  });

  it('inspects Solana pending (no numeric count) and Sui GraphQL confirmed / failed transactions', async () => {
    const solPendingFetch = vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
      const body = JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as { method: string };
      if (body.method === 'getSignatureStatuses') {
        return Promise.resolve(
          new Response(JSON.stringify({ result: { value: [{ err: null, confirmationStatus: 'confirmed' }] } }), { status: 200 }),
        );
      }
      return Promise.resolve(new Response(JSON.stringify({ result: null }), { status: 200 }));
    });

    const solPending = await lookupTransaction(SOL_TX, {
      expected: {
        id: 'zkpay1sol',
        family: 'solana',
        caip2: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp',
        networkName: 'Solana',
        testnet: false,
        depositAddress: SOL_DEST,
        destinationAddress: SOL_DEST,
        expectedSymbol: 'SOL',
      },
      apiBaseUrl: null,
      rpcOverrideUrls: { 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp': ['https://sol-rpc.test'] },
      fetchFn: solPendingFetch,
    });
    expect(solPending.status).toBe('pending');
    expect(solPending.explanation).toBe('Pending on Solana, confirming.');
    expect(solPending.confirmationsRequired).toBeUndefined();

    // Sui GraphQL confirmed match
    const suiDeposit = '0x00000000000000000000000000000000000000000000000000000000000000ab';
    const suiUsdc = '0xdba34672e30cb065b1f93e3ab55318768fd6fef66c15942c9f7cb846e2f900e7::usdc::USDC';
    const suiMatchFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            transactionBlock: {
              effects: {
                status: 'SUCCESS',
                checkpoint: { sequenceNumber: 42 },
                balanceChanges: {
                  nodes: [{ owner: { address: suiDeposit }, coinType: { repr: suiUsdc }, amount: '25000000' }],
                },
              },
            },
          },
        }),
        { status: 200 },
      ),
    );
    const suiMatched = await lookupTransaction(SUI_TX, {
      expected: {
        id: 'zkpay1sui',
        family: 'sui',
        caip2: 'sui:mainnet',
        networkName: 'Sui',
        testnet: false,
        depositAddress: suiDeposit,
        destinationAddress: SUI_DEST,
        expectedAssetContract: suiUsdc,
        expectedSymbol: 'USDC',
      },
      apiBaseUrl: null,
      rpcOverrideUrls: { 'sui:mainnet': ['https://graphql.mainnet.sui.io/graphql'] },
      fetchFn: suiMatchFetch,
    });
    expect(suiMatched.status).toBe('matched');
  });

  it('opens ProblemSolverDialog from Checkout footer with zero wallet-connect controls and one-click /x/<id> navigation', async () => {
    const minted = await mintId(
      { network: 'eip155:8453', asset: 'USDC', amount: '25.00' },
      { destination: MERCHANT_DEST, snapshot: ACTIVE_SNAPSHOT },
    );
    const reader: Eip155Reader = {
      getCode: vi.fn().mockResolvedValue(new Uint8Array(0)),
      getBalance: vi.fn().mockResolvedValue(0n),
      call: vi.fn().mockResolvedValue(Uint8Array.from([0x01])),
    };

    render(
      <PayApp
        initialPathname={`/p/${minted.id}`}
        apiBaseUrl={null}
        pipelineOptions={{
          apiBaseUrl: null,
          readerOverride: reader,
          crossCheckReaderOverride: reader,
        }}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Problem?' })).toBeDefined();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Problem?' }));
    expect(screen.getByText('Problem with your payment?')).toBeDefined();
    expect(screen.queryByRole('button', { name: /Connect wallet/i })).toBeNull();

    // Stuck path reassurance
    fireEvent.click(screen.getByRole('button', { name: "It's stuck at the payment address" }));
    expect(screen.getByText(/You don't need to do anything/)).toBeDefined();

    // One-click recovery link navigates to /x/<id>
    const recordLink = screen.getByRole('link', { name: 'Open read-only record (/x)' });
    expect(recordLink.getAttribute('href')).toBe(`/x/${minted.id}`);
  });
});

describe('PAY-10: Link previews (OG/Twitter metadata), Travel Rule card, and Hosted Solana extras', () => {
  it('generates clean generic OG/Twitter tags for /p/<id> and /P/<ID> via Pages middleware with zero merchant names or third-party URLs', async () => {
    const minted = await mintId(
      { network: 'eip155:8453', asset: 'USDC', amount: '25.00' },
      { destination: MERCHANT_DEST, snapshot: ACTIVE_SNAPSHOT },
    );

    const og = buildPaymentOgMetadata(minted.id);
    expect(og.decoded).toBe(true);
    expect(og.title).toBe('Pay 25.00 USDC on Base — zkpay');
    expect(og.description).toContain('25.00 USDC on Base');
    expect(og.description).not.toContain('http');

    // Uppercase /P/<ID> route also decodes cleanly
    const baseHtml = fs.readFileSync(
      path.resolve(import.meta.dirname, '../index.html'),
      'utf8',
    );
    const res = await handlePaymentPreviewMiddleware({
      request: new Request(`https://pay.zkpay.cc/P/${minted.id.toUpperCase()}`),
      next: () =>
        Promise.resolve(
          new Response(baseHtml, {
            status: 200,
            headers: { 'content-type': 'text/html; charset=utf-8' },
          }),
        ),
    });

    const html = await res.text();
    expect(html).toContain('<title>Pay 25.00 USDC on Base — zkpay</title>');
    expect(html).toContain('property="og:title" content="Pay 25.00 USDC on Base — zkpay"');
    expect(html).toContain('name="twitter:card" content="summary"');
    expect(res.headers.get('x-frame-options')).toBe('DENY');
    expect(res.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");

    // Damaged / XSS attempt falls back safely with strict HTML escaping
    const badOg = buildPaymentOgMetadata('"><script>alert(1)</script>');
    expect(badOg.decoded).toBe(false);
    const safeHtml = injectOgTagsIntoHtml(baseHtml, {
      ...badOg,
      title: 'Test <script>"&</script>',
    });
    expect(safeHtml).not.toContain('<script>alert');
    expect(safeHtml).toContain('&lt;script&gt;');
  });

  it('shows hosted Solana Transaction Request QR only when /api/solana/tx/<id> returns 200, and polls ATA pre-funding over RPC', async () => {
    const mintedSol = await mintId(
      { network: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp', asset: 'USDC', amount: '25.00' },
      { destination: SOL_DEST, snapshot: ACTIVE_SNAPSHOT },
    );
    const { programAccountData, programDataBytes } = loadSolanaFixtureProgramData(0);
    let ataCreated = false;

    const solReader: SolanaReader = {
      getGenesisHash: vi.fn().mockResolvedValue(SOL_MAINNET_GENESIS),
      getAccountInfo: vi.fn().mockImplementation((addr: string): Promise<SolanaAccountInfo | null> => {
        if (addr === SOL_PROGRAM_ID) {
          return Promise.resolve({
            lamports: 1_000_000n,
            owner: BPF_LOADER_UPGRADEABLE_ID,
            executable: true,
            data: programAccountData,
          });
        }
        if (addr === SOL_PROGRAM_DATA_ID) {
          return Promise.resolve({
            lamports: 10_000_000n,
            owner: BPF_LOADER_UPGRADEABLE_ID,
            executable: false,
            data: programDataBytes,
          });
        }
        if (ataCreated) {
          return Promise.resolve({
            lamports: 754_000n,
            owner: TOKEN_PROGRAM_ID,
            executable: false,
            data: new Uint8Array(165),
          });
        }
        return Promise.resolve(null);
      }),
      getBalance: vi.fn().mockResolvedValue(0n),
      getTokenAccountBalance: vi.fn().mockResolvedValue(null),
      getSignaturesForAddress: vi.fn().mockResolvedValue([]),
    };

    const hostedFetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.includes(`/api/solana/tx/${mintedSol.id}`)) {
        return Promise.resolve(new Response(JSON.stringify({ label: 'zkpay' }), { status: 200 }));
      }
      if (url.includes('/prefund') && init?.method === 'POST') {
        ataCreated = true;
        return Promise.resolve(new Response(JSON.stringify({ status: 'accepted' }), { status: 202 }));
      }
      if (url.includes('/v2/risk/destination')) {
        return Promise.resolve(new Response(JSON.stringify({ flagged: false }), { status: 200 }));
      }
      return Promise.resolve(new Response(null, { status: 404 }));
    });

    const { container } = render(
      <PayApp
        initialPathname={`/p/${mintedSol.id}`}
        apiBaseUrl="https://api.zkpay.cc"
        pipelineOptions={{
          apiBaseUrl: 'https://api.zkpay.cc',
          readerOverride: solReader,
          fetchFn: hostedFetch,
        }}
      />,
    );

    await waitFor(() => {
      const card = container.querySelector('.zk-qr-card');
      expect(card?.getAttribute('data-qr-ecc')).toBe('M');
      expect(Number(card?.getAttribute('data-qr-version'))).toBeLessThanOrEqual(14);
      expect(card?.textContent).toContain('prepare the transaction');
    });

    // Trigger Solana SPL token account pre-funding and verify factual Travel Rule details in Payment details drawer
    fireEvent.click(
      screen.getByRole('button', { name: /Paying from an exchange\? Activate USDC account first/ }),
    );
    await waitFor(() => {
      expect(screen.getByText(/Ready for exchange withdrawals/)).toBeDefined();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Payment details' }));
    expect(screen.getByText(/immutable smart contract that no person or company controls/)).toBeDefined();
    expect(container.textContent).not.toMatch(/compliant|exempt/i);
  });
});
