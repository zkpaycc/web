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
  type SolanaReader,
  type SuiReader,
} from '@zkpay/core';
import { eip155Adapter, schemeConstants as evmSchemeConstants } from '@zkpay/sdk/evm';
import { SYSTEM_PROGRAM_ID } from '@zkpay/sdk/solana';
import { suiAdapter } from '@zkpay/sdk/sui';
import { createUiStrings } from '@zkpay/i18n';
import { mintId } from '@zkpay/sdk/mint';
import { PaymentQR, UiProvider } from '@zkpay/ui';
import jsQR from 'jsqr';
import { encode as encodeQr } from 'uqr';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  SOL_DEST,
  SUI_DEST,
  buildActiveSnapshot,
  createEip155FixtureReader,
  createSolanaFixtureReader,
  createSuiFixtureReader,
} from '../test/chain-fixtures.ts';
import { asksSanctionsList } from '../test/sanctions-list.ts';
import {
  CreateScreen,
  PayApp,
  buildPaymentOgMetadata,
  handlePaymentPreviewMiddleware,
  injectOgTagsIntoHtml,
  runPaymentPipeline,
} from './index.ts';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const MERCHANT_DEST = '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC';
const ACTIVE_SNAPSHOT = buildActiveSnapshot();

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
      { network: 'eip155:8453', asset: 'USDC', amount: 25_000_000n },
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
      { network: 'eip155:8453', asset: 'USDC', amount: 25_000_000n },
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
          rpcOverrideUrls: {
            'eip155:8453': ['https://rpc-primary.example.test', 'https://rpc-lying.example.test'],
          },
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
      { network: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp', asset: 'USDC', amount: 25_000_000n },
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
    const resDisagree = await runPaymentPipeline(minted.id, {
      apiBaseUrl: null,
      rpcOverrideUrls: {
        'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp': [
          'https://sol-a.example.test',
          'https://sol-b.example.test',
        ],
      },
      readerOverride: createSolanaFixtureReader(),
      crossCheckReaderOverride: createSolanaFixtureReader({ upgradeable: true }),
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
      readerOverride: createSolanaFixtureReader({ upgradeable: true }),
    });
    expect(resUpgradeable).toMatchObject({
      ok: false,
      stop: { kind: 'anchor_failed', reason: 'upgradeable' },
    });
  });

  it('Sui: all RPCs down keeps decoded terms visible with RpcPicker; mutable package blocks pay controls', async () => {
    const minted = await mintId(
      { network: 'sui:mainnet', asset: 'USDC', amount: 25_000_000n },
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

    const resMutable = await runPaymentPipeline(minted.id, {
      apiBaseUrl: null,
      readerOverride: createSuiFixtureReader({ immutable: false }),
    });
    expect(resMutable).toMatchObject({
      ok: false,
      stop: { kind: 'anchor_failed', reason: 'not-immutable' },
    });
  });
});

describe('TEST-07: Recipient-trust, custom tokens, destination checks, zero-address, lookalike & sanctions banner', () => {
  it('renders unlisted custom ERC-20 token as Unknown token with atomic units and inline contract address', async () => {
    const customToken = '0x1111111111111111111111111111111111111111';
    const minted = await mintId(
      {
        network: 'eip155:8453',
        asset: { address: customToken, decimals: 6 },
        amount: 42_000_000n,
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
      { network: 'eip155:8453', asset: 'USDC', amount: 25_000_000n },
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

  it('never shows a warning when the sanctions list is down, and never asks it offline', async () => {
    const minted = await mintId(
      { network: 'eip155:8453', asset: 'USDC', amount: 25_000_000n },
      { destination: MERCHANT_DEST, snapshot: ACTIVE_SNAPSHOT },
    );
    const reader = createEip155FixtureReader();

    const failingFetch = vi.fn<typeof fetch>().mockImplementation((_input, init) =>
      Promise.resolve(new Response(null, { status: asksSanctionsList(init) ? 500 : 404 })),
    );

    const { unmount } = render(
      <PayApp
        initialPathname={`/p/${minted.id}`}
        apiBaseUrl="https://api.zkpay.cc"
        pipelineOptions={{
          apiBaseUrl: 'https://api.zkpay.cc',
          fetchFn: failingFetch,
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

    expect(failingFetch.mock.calls.some(([, init]) => asksSanctionsList(init))).toBe(true);

    const offlineFetch = vi.fn();
    render(
      <PayApp
        initialPathname={`/p/${minted.id}`}
        apiBaseUrl={null}
        pipelineOptions={{
          apiBaseUrl: null,
          fetchFn: offlineFetch,
          readerOverride: reader,
          crossCheckReaderOverride: reader,
        }}
      />,
    );
    await waitFor(() => {
      expect(screen.getByText(/Send 25\.00 USDC/)).toBeDefined();
    });
    expect(offlineFetch).not.toHaveBeenCalled();
  });

  it('refuses zero-address destinations across EVM, Solana, and Sui on CreateScreen', async () => {
    render(
      <UiProvider strings={createUiStrings('en')}>
        <CreateScreen
          apiBaseUrl={null}
          isMirrorFragment={false}
          pipelineOptions={{ readerOverride: createEip155FixtureReader() }}
          snapshotOverride={ACTIVE_SNAPSHOT}
        />
      </UiProvider>,
    );

    // 1. EVM zero address
    fireEvent.change(screen.getByLabelText('Your address'), {
      target: { value: '0x0000000000000000000000000000000000000000' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create payment link' }));
    await waitFor(() => {
      expect(screen.getByText(/Zero EVM address/)).toBeDefined();
    });
    expect(screen.queryByText('Payment link ready')).toBeNull();

    // 2. Solana zero pubkey (32 zero bytes = 11111111111111111111111111111111)
    fireEvent.change(screen.getByLabelText('Network'), {
      target: { value: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp' },
    });
    fireEvent.change(screen.getByLabelText('Your address'), {
      target: { value: SYSTEM_PROGRAM_ID },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create payment link' }));
    await waitFor(() => {
      expect(screen.getByText(/all-zero system program address/)).toBeDefined();
    });
    expect(screen.queryByText('Payment link ready')).toBeNull();

    // 3. Sui zero address
    fireEvent.change(screen.getByLabelText('Network'), {
      target: { value: 'sui:mainnet' },
    });
    fireEvent.change(screen.getByLabelText('Your address'), {
      target: { value: '0x0000000000000000000000000000000000000000000000000000000000000000' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create payment link' }));
    await waitFor(() => {
      expect(screen.getByText(/Zero Sui address/)).toBeDefined();
    });
    expect(screen.queryByText('Payment link ready')).toBeNull();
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

    // Solana bare address (ECC H <= V6)
    const solMinted = await mintId(
      { network: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp', asset: 'USDC', amount: 25_000_000n },
      { destination: SOL_DEST, snapshot: ACTIVE_SNAPSHOT },
    );
    const solAddrDecoded = decodeQrIndependently(solMinted.deposit.address, 'H');
    expect(solAddrDecoded.decoded).toBe(solMinted.deposit.address);
    expect(solAddrDecoded.version).toBeLessThanOrEqual(6);

    // Sui bare address (ECC H <= V8) and sui:pay URI (ECC M <= V14, zero registry=)
    const suiMinted = await mintId(
      { network: 'sui:mainnet', asset: 'USDC', amount: 999_999_999_999_000_000n },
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
          request={suiReq.kind === 'uri' ? suiReq.uri : ''}
          kind="uri"
          fallbackAddress={suiMinted.deposit.address}
          caption="Sui payment request"
          networkName="Sui"
        />
      </UiProvider>,
    );
    const card = container.querySelector('.zk-qr-card');
    expect(card?.getAttribute('data-qr-ecc')).toBe('M');
    expect(Number(card?.getAttribute('data-qr-version'))).toBeLessThanOrEqual(14);
  });
});

describe('PAY-10 & TEST-07: Problem Solver', () => {
  it('opens ProblemSolverDialog from Checkout footer with zero wallet-connect controls and one-click /x/<id> navigation', async () => {
    const minted = await mintId(
      { network: 'eip155:8453', asset: 'USDC', amount: 25_000_000n },
      { destination: MERCHANT_DEST, snapshot: ACTIVE_SNAPSHOT },
    );
    const reader = createEip155FixtureReader();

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
      { network: 'eip155:8453', asset: 'USDC', amount: 25_000_000n },
      { destination: MERCHANT_DEST, snapshot: ACTIVE_SNAPSHOT },
    );

    const og = buildPaymentOgMetadata(minted.id);
    expect(og.decoded).toBe(true);
    expect(og.title).toBe('Pay 25.00 USDC on Base - zkpay');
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
    expect(html).toContain('<title>Pay 25.00 USDC on Base - zkpay</title>');
    expect(html).toContain('property="og:title" content="Pay 25.00 USDC on Base - zkpay"');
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

  it('shows the deposit address as the Solana QR, whatever the page host answers, and leaves the token account cost to the payer', async () => {
    const mintedSol = await mintId(
      { network: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp', asset: 'USDC', amount: 25_000_000n },
      { destination: SOL_DEST, snapshot: ACTIVE_SNAPSHOT },
    );
    const solReader = createSolanaFixtureReader({ getOtherAccount: () => null });

    const hostedFetch = vi.fn().mockImplementation((url: string) => {
      if (url.startsWith(window.location.origin)) {
        return Promise.resolve(new Response('<!doctype html>', { status: 200 }));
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
      expect(card?.getAttribute('data-qr-ecc')).toBe('H');
      expect(Number(card?.getAttribute('data-qr-version'))).toBeLessThanOrEqual(6);
    });

    await screen.findByText(/Your wallet also pays about .* SOL to open this address's USDC account/);
    expect(screen.queryByRole('button', { name: /Activate/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Payment details' }));
    expect(screen.getByText(/immutable smart contract that no person or company controls/)).toBeDefined();
    expect(container.textContent).not.toMatch(/compliant|exempt/i);
  });
});
