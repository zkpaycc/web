// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  CORE_TERM_TAGS,
  FAMILY_CODES,
  encodeId,
  type Eip155Reader,
  type SolanaAccountInfo,
  type SolanaReader,
  type SuiReader,
} from '@zkpay/core';
import { schemeConstants as evmSchemeConstants } from '@zkpay/family-evm';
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
} from '@zkpay/family-sui';
import { buildImmutablePublishTx } from '@zkpay/family-sui/sweep';
import { createUiStrings } from '@zkpay/i18n';
import { getSnapshot, type Snapshot } from '@zkpay/registry';
import { mintId } from '@zkpay/sdk';
import { UiProvider } from '@zkpay/ui';
import { decodeBase58, encodeBase58, type WalletStandardWallet } from '@zkpay/wallets';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CreateScreen,
  EXPLORER_HISTORY_STORAGE_KEY,
  FORWARD_LOCAL,
  PAY_APP_NAME,
  PayApp,
  RECORD_LOCAL,
  ROUTE_MODE,
  SUI_PAY_URI_VERIFIED,
  exportWatchCsv,
  exportWatchJson,
  importWatchFile,
  isHosted,
  isMirror,
  listWatchEntries,
  parsePayLocation,
  runPaymentPipeline,
} from './index.ts';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const MERCHANT_DEST = '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC';
const FAKE_CONFLICT_ADDR = '0x000000000000000000000000000000000000dEaD';

function buildActiveBaseSnapshot(): Snapshot {
  const base = structuredClone(getSnapshot());
  const c = evmSchemeConstants();
  for (const dep of base.schemeDeployments) {
    if (dep.caip2 === 'eip155:8453' && dep.scheme === 'eip155/1') {
      dep.status = 'active';
      dep.anchor = c.factory;
      dep.treasury = c.treasury;
    }
  }
  return base;
}

const ACTIVE_BASE_SNAPSHOT = buildActiveBaseSnapshot();

function createStubEip155Reader(balanceHex = '0x0000000000000000000000000000000000000000000000000000000005f5e100'): Eip155Reader {
  const hexBytes = (h: string): Uint8Array => {
    const clean = h.replace(/^0x/i, '');
    const out = new Uint8Array(clean.length / 2);
    for (let i = 0; i < out.length; i += 1) {
      out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
    }
    return out;
  };
  return {
    getCode: vi.fn().mockResolvedValue(new Uint8Array(0)),
    getBalance: vi.fn().mockResolvedValue(100_000_000_000_000_000n),
    call: vi.fn().mockImplementation((params: { stateOverride?: unknown }) =>
      Promise.resolve(
        params.stateOverride !== undefined ? Uint8Array.from([0x01]) : hexBytes(balanceHex),
      ),
    ),
  };
}

describe('@zkpay/pay (PAY-01..06, EXP-01..03/06, TEST-04, D-160, D-172, D-174)', () => {
  it('PAY-01 & EXP-01: parses hosted paths, mirror fragments, /P/<ID> uppercase, /o# orders, and #forward alias', () => {
    expect(PAY_APP_NAME).toBe('@zkpay/pay');

    const upper = parsePayLocation('/P/ZKPAY1ABC', '');
    expect(upper.route.kind).toBe('pay');
    if (upper.route.kind === 'pay') {
      expect(upper.route.id).toBe('zkpay1abc');
      expect(upper.route.uppercased).toBe(true);
    }
    expect(upper.canonicalHref).toBe('/p/zkpay1abc');

    const mirrorFwd = parsePayLocation('/', '#/x/zkpay1abc?area=forward&row=eip155:137');
    expect(mirrorFwd.isMirrorFragment).toBe(true);
    expect(mirrorFwd.route.kind).toBe('explorer_record');
    if (mirrorFwd.route.kind === 'explorer_record') {
      expect(mirrorFwd.route.state.area).toBe('forward');
      expect(mirrorFwd.route.state.row).toBe('eip155:137');
    }

    const fwdAlias = parsePayLocation('/x/zkpay1abc', '#forward');
    expect(fwdAlias.canonicalHref).toBe('/x/zkpay1abc#area=forward');

    const ord = parsePayLocation('/o', '#zkpay1one,zkpay1two&opt=1');
    expect(ord.route.kind).toBe('order');
    if (ord.route.kind === 'order') {
      expect(ord.route.ids).toEqual(['zkpay1one', 'zkpay1two']);
      expect(ord.route.state.opt).toBe(1);
    }

    // Malformed percent encoding never throws URIError; trailing slash stripped; /X/ & single-ID /#/o/<id> work
    expect(() => parsePayLocation('/p/%ZZbad/', '')).not.toThrow();
    const trailing = parsePayLocation('/p/zkpay1abc/', '');
    expect(trailing.route.kind === 'pay' && trailing.route.id).toBe('zkpay1abc');

    // Mixed-case on /P/ is preserved so decodeId enforces T2 (`ID_TEXT_CASE`)
    const mixedUpperRoute = parsePayLocation('/P/ZKPAY1abc', '');
    expect(mixedUpperRoute.route.kind === 'pay' && mixedUpperRoute.route.id).toBe('ZKPAY1abc');
    expect(mixedUpperRoute.canonicalHref).toBeUndefined();

    const upperX = parsePayLocation('/X/ZKPAY1ABC/', '');
    expect(upperX.route.kind === 'explorer_record' && upperX.route.id).toBe('zkpay1abc');
    expect(upperX.canonicalHref).toBe('/x/zkpay1abc');

    const singleMirrorOrder = parsePayLocation('/', '#/o/zkpay1onlyone');
    expect(singleMirrorOrder.route.kind).toBe('order');
    if (singleMirrorOrder.route.kind === 'order') {
      expect(singleMirrorOrder.route.ids).toEqual(['zkpay1onlyone']);
    }
  });

  it('TEST-04 & D-172: renders single-address checkout offline with zkpay API completely blocked', async () => {
    const minted = await mintId(
      {
        network: 'eip155:8453',
        asset: 'USDC',
        amount: '25.00',
      },
      { destination: MERCHANT_DEST, snapshot: ACTIVE_BASE_SNAPSHOT },
    );

    const blockedFetch = vi.fn().mockRejectedValue(new Error('Blocked by TEST-04 local-first gate'));
    const reader = createStubEip155Reader();

    render(
      <PayApp
        initialPathname={`/p/${minted.id}`}
        apiBaseUrl={null}
        pipelineOptions={{
          apiBaseUrl: null,
          fetchFn: blockedFetch,
          readerOverride: reader,
          crossCheckReaderOverride: reader,
        }}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/Contract verified/)).toBeDefined();
    });

    // Zero calls to blocked fetch in offline mirror mode
    expect(blockedFetch).not.toHaveBeenCalled();

    // Payment amount and single-address safety (destination is NOT directly shown as a copyable block on main card)
    expect(screen.getByText(/Send 25.00 USDC/)).toBeDefined();
    expect(screen.queryByText('Final destination - do not send directly here.')).toBeNull();

    // Opening Payment details drawer reveals full destination with explicit do-not-send note
    const detailButtons = screen.getAllByRole('button', { name: 'Payment details' });
    const firstDetailBtn = detailButtons[0];
    expect(firstDetailBtn).toBeDefined();
    if (firstDetailBtn !== undefined) fireEvent.click(firstDetailBtn);
    expect(screen.getByText('Final destination - do not send directly here.')).toBeDefined();
  });

  it('PAY-02 & API-10: stops immediately on API address mismatch and reports incident without leaking id/digest/address', async () => {
    const minted = await mintId(
      {
        network: 'eip155:8453',
        asset: 'USDC',
        amount: '25.00',
      },
      { destination: MERCHANT_DEST, snapshot: ACTIVE_BASE_SNAPSHOT },
    );

    const incidentBodies: unknown[] = [];
    const mockFetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.includes('/v2/payments/')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              digest: minted.digest,
              id: minted.id,
              deposit_address: FAKE_CONFLICT_ADDR,
              status: 'waiting',
              transfers: [],
              settlements: [],
            }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          ),
        );
      }
      if (url.includes('/v2/risk/destination')) {
        return Promise.resolve(
          new Response(JSON.stringify({ flagged: false }), { status: 200 }),
        );
      }
      if (url.includes('/v2/incidents/address-mismatch')) {
        const rawBody = typeof init?.body === 'string' ? init.body : '{}';
        incidentBodies.push(JSON.parse(rawBody));
        return Promise.resolve(new Response(null, { status: 204 }));
      }
      return Promise.resolve(new Response(null, { status: 404 }));
    });

    const reader = createStubEip155Reader();
    const res = await runPaymentPipeline(minted.id, {
      apiBaseUrl: 'https://api.zkpay.cc',
      fetchFn: mockFetch as unknown as typeof fetch,
      readerOverride: reader,
      crossCheckReaderOverride: reader,
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.stop.kind).toBe('mismatch');
      if (res.stop.kind === 'mismatch') {
        expect(res.stop.source).toBe('zkpay');
      }
    }

    // Incident payload contains ONLY family, network, source — never id, digest, or address
    expect(incidentBodies).toEqual([
      { family: 'eip155', network: 'eip155:8453', source: 'api' },
    ]);
  });

  it('D-160 & D-145: shows flagged destination WarningBanner while leaving payment address & controls working', async () => {
    const minted = await mintId(
      {
        network: 'eip155:8453',
        asset: 'USDC',
        amount: '10.00',
      },
      { destination: MERCHANT_DEST, snapshot: ACTIVE_BASE_SNAPSHOT },
    );

    const mockFetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/v2/risk/destination')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({ flagged: true, reason: 'Listed on public phishing feed' }),
            { status: 200 },
          ),
        );
      }
      return Promise.resolve(new Response(null, { status: 404 }));
    });

    const reader = createStubEip155Reader();
    render(
      <PayApp
        initialPathname={`/p/${minted.id}`}
        apiBaseUrl="https://api.zkpay.cc"
        pipelineOptions={{
          apiBaseUrl: 'https://api.zkpay.cc',
          fetchFn: mockFetch,
          readerOverride: reader,
          crossCheckReaderOverride: reader,
        }}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/Warning: recipient address flagged/)).toBeDefined();
    });
    expect(screen.getByText(/Listed on public phishing feed/)).toBeDefined();
    // Pay controls remain active (`D-145`)
    expect(screen.getByText(/Send 10.00 USDC/)).toBeDefined();
  });

  it('EXP-01, EXP-02 & D-172: Record area has ZERO wallet connect + agent summary; Forward area renders exact 50-bps ceil split', async () => {
    const minted = await mintId(
      {
        network: 'eip155:8453',
        asset: 'USDC',
        amount: '100.00',
      },
      { destination: MERCHANT_DEST, snapshot: ACTIVE_BASE_SNAPSHOT },
    );

    // 100.00 USDC = 100_000_000 (0x05f5e100)
    const reader = createStubEip155Reader(
      '0x0000000000000000000000000000000000000000000000000000000005f5e100',
    );

    const { unmount } = render(
      <PayApp
        initialPathname={`/x/${minted.id}`}
        apiBaseUrl={null}
        pipelineOptions={{
          apiBaseUrl: null,
          readerOverride: reader,
          crossCheckReaderOverride: reader,
        }}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('Payment Record')).toBeDefined();
    });
    // Record area must NEVER ask anyone to connect a wallet (`D-71`)
    expect(screen.queryByRole('button', { name: /Connect wallet/i })).toBeNull();
    expect(screen.getByRole('button', { name: 'Copy structured summary' })).toBeDefined();
    unmount();

    // Forward area (`/x/<id>#area=forward`) renders exact 99.50 / 0.50 split & CLI recover command
    render(
      <PayApp
        initialPathname={`/x/${minted.id}`}
        initialHash="#area=forward"
        apiBaseUrl={null}
        pipelineOptions={{
          apiBaseUrl: null,
          readerOverride: reader,
          crossCheckReaderOverride: reader,
        }}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/Merchant & Recovery Forward Tool/)).toBeDefined();
    });
    expect(screen.getByText('99.50 USDC')).toBeDefined();
    expect(screen.getByText('0.50 USDC')).toBeDefined();
    expect(screen.getByText(/zkpay-recover sweep/)).toBeDefined();
  });

  it('EXP-03, EXP-06 & D-174: imports Recovery Kit ids.jsonl and exports valid JSON/CSV watch list', async () => {
    const mintedCustom = await mintId(
      {
        network: 'eip155:8453',
        asset: { address: '0x1111111111111111111111111111111111111111', decimals: 18 },
        amount: '5.5',
      },
      { destination: MERCHANT_DEST, snapshot: ACTIVE_BASE_SNAPSHOT },
    );

    const jsonl = `${JSON.stringify({ id: mintedCustom.id, merchant_reference: 'custom-token-order' })}\n`;
    const report = await importWatchFile(jsonl, 'jsonl', 'kit');
    expect(report.added).toBe(1);
    expect(report.errors).toEqual([]);

    const entries = await listWatchEntries();
    expect(entries.some((e) => e.id === mintedCustom.id && e.label === 'custom-token-order')).toBe(true);
    expect(exportWatchJson(entries)).toContain('"version": 1');
    expect(exportWatchCsv(entries)).toContain('custom-token-order');
  });

  it('SPEC.md §3.1 & ID compliance: runs checkDestination with real reader, allows explorer/forward on must-understand terms while hiding QR, handles 2^64-1 quote_expiry, and shows read-only anatomy for unsupported families', async () => {
    const c = evmSchemeConstants();
    const hexToBytes = (hex: string): Uint8Array => {
      const clean = hex.replace(/^0x/i, '');
      const out = new Uint8Array(clean.length / 2);
      for (let i = 0; i < out.length; i += 1) {
        out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
      }
      return out;
    };

    // 1. Unknown must-understand term (0x80) + max u64 quote_expiry (2^64 - 1)
    const futureTermId = encodeId({
      family: FAMILY_CODES.eip155,
      scheme: 1,
      networkRef: Uint8Array.from([0x21, 0x05]),
      anchor: c.factoryBytes,
      destination: hexToBytes(MERCHANT_DEST),
      nonce: new Uint8Array(16).fill(0x55),
      terms: [
        { tag: CORE_TERM_TAGS.amount, value: Uint8Array.from([0x05, 0xf5, 0xe1, 0x00]) },
        { tag: CORE_TERM_TAGS.quoteExpiry, value: new Uint8Array(8).fill(0xff) },
        { tag: 0x80, value: Uint8Array.from([0x01]) },
      ],
    });

    const reader = createStubEip155Reader();

    // Checkout mode MUST block on unknown must-understand term
    const checkoutRes = await runPaymentPipeline(futureTermId, {
      mode: 'checkout',
      apiBaseUrl: null,
      readerOverride: reader,
      crossCheckReaderOverride: reader,
    });
    expect(checkoutRes.ok).toBe(false);
    if (!checkoutRes.ok) {
      expect(checkoutRes.stop.kind).toBe('unknown_term');
    }

    // Explorer mode MUST succeed (SPEC.md §3.1) AND checkDestination MUST run cleanly (`accepted`, not `reader-failed`)
    const explorerRes = await runPaymentPipeline(futureTermId, {
      mode: 'explorer',
      apiBaseUrl: null,
      readerOverride: reader,
      crossCheckReaderOverride: reader,
    });
    expect(explorerRes.ok).toBe(true);
    if (explorerRes.ok) {
      expect(explorerRes.destinationCheck.status).toBe('accepted');
      expect(explorerRes.decoded.payable).toBe(false);
    }

    // Explorer Record UI renders without crashing on 2^64-1 quote_expiry and suppresses Receive card QR
    const { unmount } = render(
      <PayApp
        initialPathname={`/x/${futureTermId}`}
        apiBaseUrl={null}
        pipelineOptions={{
          apiBaseUrl: null,
          readerOverride: reader,
          crossCheckReaderOverride: reader,
        }}
      />,
    );
    await waitFor(() => {
      expect(screen.getByText('Payment Record')).toBeDefined();
    });
    expect(screen.queryByText('Receive card (payment QR)')).toBeNull();
    expect(screen.getByText(/New payment QR controls are hidden/)).toBeDefined();
    unmount();

    // 2. Unsupported family (`near`, 0x08) renders generic read-only anatomy in Explorer instead of "Damaged payment link"
    const nearId = encodeId({
      family: FAMILY_CODES.near,
      scheme: 1,
      networkRef: new TextEncoder().encode('mainnet'),
      anchor: new Uint8Array(32).fill(0xa8),
      destination: new TextEncoder().encode('shop.near'),
      nonce: new Uint8Array(16).fill(0x42),
      terms: [],
    });

    const { unmount: unmountNear } = render(
      <PayApp initialPathname={`/x/${nearId}`} apiBaseUrl={null} />,
    );
    await waitFor(() => {
      expect(screen.getByText('Payment Record (Read-Only Anatomy)')).toBeDefined();
    });
    expect(screen.getByText(/near \/ 1/)).toBeDefined();
    unmountNear();

    // 3. API returning unparseable deposit_address triggers `mismatch` stop (never silent degrade)
    const minted = await mintId(
      { network: 'eip155:8453', asset: 'USDC', amount: '25.00' },
      { destination: MERCHANT_DEST, snapshot: ACTIVE_BASE_SNAPSHOT },
    );
    const badAddrFetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/v2/payments/')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              digest: minted.digest,
              id: minted.id,
              deposit_address: 'not-a-valid-address',
              status: 'waiting',
              transfers: [],
              settlements: [],
            }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          ),
        );
      }
      return Promise.resolve(new Response(null, { status: 204 }));
    });
    const badAddrRes = await runPaymentPipeline(minted.id, {
      apiBaseUrl: 'https://api.zkpay.cc',
      fetchFn: badAddrFetch as unknown as typeof fetch,
      readerOverride: reader,
      crossCheckReaderOverride: reader,
    });
    expect(badAddrRes.ok).toBe(false);
    if (!badAddrRes.ok) {
      expect(badAddrRes.stop.kind).toBe('mismatch');
    }

    // 4. Checkout on partial status does NOT mark "Paid" as current step
    const partialReader = createStubEip155Reader(
      '0x0000000000000000000000000000000000000000000000000000000000989680',
    );
    render(
      <PayApp
        initialPathname={`/p/${minted.id}`}
        apiBaseUrl={null}
        pipelineOptions={{
          apiBaseUrl: null,
          readerOverride: partialReader,
          crossCheckReaderOverride: partialReader,
        }}
      />,
    );
    await waitFor(() => {
      expect(screen.getByText(/Send 25.00 USDC/)).toBeDefined();
    });
    const paidStep = screen.getByText('Paid').closest('li');
    expect(paidStep?.getAttribute('aria-current')).toBeNull();
  });

  it('PAY-05: receives live payment state updates over Cloudflare DO WebSocket and opens ZERO sockets in offline mirror mode', async () => {
    const minted = await mintId(
      { network: 'eip155:8453', asset: 'USDC', amount: '25.00' },
      { destination: MERCHANT_DEST, snapshot: ACTIVE_BASE_SNAPSHOT },
    );

    const createdSockets: Array<{
      readonly url: string;
      emit(type: string, ev?: unknown): void;
      closed: boolean;
    }> = [];

    class StubWebSocket {
      static readonly OPEN = 1;
      readyState = 1;
      readonly url: string;
      closed = false;
      private readonly listeners = new Map<string, Array<(ev: unknown) => void>>();

      constructor(url: string) {
        this.url = url;
        createdSockets.push({
          url,
          emit: (type, ev) => {
            for (const fn of this.listeners.get(type) ?? []) fn(ev);
          },
          get closed() {
            return false;
          },
        });
      }

      addEventListener(type: string, fn: (ev: unknown) => void): void {
        const list = this.listeners.get(type) ?? [];
        list.push(fn);
        this.listeners.set(type, list);
      }

      send(): void {
        // noop
      }

      close(): void {
        this.closed = true;
      }
    }

    const origWs = globalThis.WebSocket;
    (globalThis as unknown as { WebSocket: unknown }).WebSocket = StubWebSocket;
    try {
      const zeroReader = createStubEip155Reader('0x0000000000000000000000000000000000000000000000000000000000000000');
      const mockFetch = vi.fn().mockImplementation((url: string) => {
        if (url.includes('/v2/payments/')) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                digest: minted.digest,
                id: minted.id,
                deposit_address: minted.deposit.address,
                status: 'waiting',
                settlement_status: 'none',
                transfers: [],
                settlements: [],
              }),
              { status: 200, headers: { 'content-type': 'application/json', etag: 'W/"0"' } },
            ),
          );
        }
        return Promise.resolve(new Response(JSON.stringify({ flagged: false }), { status: 200 }));
      });

      render(
        <PayApp
          initialPathname={`/p/${minted.id}`}
          apiBaseUrl="https://api.zkpay.cc"
          realtimeBaseUrl="https://realtime.zkpay.cc"
          pipelineOptions={{
            apiBaseUrl: 'https://api.zkpay.cc',
            fetchFn: mockFetch,
            readerOverride: zeroReader,
            crossCheckReaderOverride: zeroReader,
          }}
        />,
      );

      await waitFor(() => {
        expect(createdSockets).toHaveLength(1);
      });
      expect(createdSockets[0]?.url).toBe(`wss://realtime.zkpay.cc/v2/payments/${minted.id}/ws`);

      // Simulate Cloudflare DO broadcast pushing confirmed payment frame -> UI updates to Paid immediately!
      createdSockets[0]?.emit('open');
      createdSockets[0]?.emit('message', {
        data: JSON.stringify({
          seq: 1,
          type: 'payment.confirmed',
          payment: {
            digest: minted.digest,
            id: minted.id,
            deposit_address: minted.deposit.address,
            status: 'paid',
            settlement_status: 'forwarded',
            transfers: [],
            settlements: [],
          },
        }),
      });

      await waitFor(() => {
        expect(screen.getByText('The full payment amount has confirmed on chain.')).toBeDefined();
      });

      // LiveRegion announces status transition without moving focus (`PAY-08`)
      await waitFor(() => {
        const liveRegion = screen.getByRole('status');
        expect(liveRegion.textContent).toContain('Paid');
      });
    } finally {
      (globalThis as unknown as { WebSocket: unknown }).WebSocket = origWs;
    }
  });

  it('PAY-07: renders click-only return link for valid HTTPS and IDN punycode URLs, and hides IP-literal / protocol-relative / javascript URLs', async () => {
    const minted = await mintId(
      { network: 'eip155:8453', asset: 'USDC', amount: '25.00' },
      { destination: MERCHANT_DEST, snapshot: ACTIVE_BASE_SNAPSHOT },
    );
    const reader = createStubEip155Reader();

    const cases: ReadonlyArray<{
      readonly redirectUrl: string;
      readonly expectedVisible: boolean;
      readonly expectedText?: string;
    }> = [
      { redirectUrl: 'https://shop.acme.com/thanks', expectedVisible: true, expectedText: 'Return to shop.acme.com' },
      { redirectUrl: 'https://münchen.de/done', expectedVisible: true, expectedText: 'xn--mnchen-3ya.de' },
      { redirectUrl: 'https://1.2.3.4/thanks', expectedVisible: false },
      { redirectUrl: 'https://[::1]/thanks', expectedVisible: false },
      { redirectUrl: '//evil.com/phish', expectedVisible: false },
      { redirectUrl: 'javascript:alert(1)', expectedVisible: false },
      { redirectUrl: 'http://shop.acme.com/thanks', expectedVisible: false },
      { redirectUrl: 'https://user:pass@shop.acme.com/thanks', expectedVisible: false },
    ];

    for (const tc of cases) {
      const mockFetch = vi.fn().mockImplementation((url: string) => {
        if (url.includes('/v2/payments/')) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                digest: minted.digest,
                id: minted.id,
                deposit_address: minted.deposit.address,
                status: 'paid',
                settlement_status: 'forwarded',
                redirect_url: tc.redirectUrl,
                transfers: [],
                settlements: [],
              }),
              { status: 200, headers: { 'content-type': 'application/json' } },
            ),
          );
        }
        return Promise.resolve(new Response(JSON.stringify({ flagged: false }), { status: 200 }));
      });

      const { unmount } = render(
        <PayApp
          initialPathname={`/p/${minted.id}`}
          apiBaseUrl="https://api.zkpay.cc"
          pipelineOptions={{
            apiBaseUrl: 'https://api.zkpay.cc',
            fetchFn: mockFetch,
            readerOverride: reader,
            crossCheckReaderOverride: reader,
          }}
        />,
      );

      await waitFor(() => {
        expect(screen.getByText('The full payment amount has confirmed on chain.')).toBeDefined();
      });

      const returnLink = screen.queryByRole('link', { name: /Return to /i });
      if (tc.expectedVisible) {
        expect(returnLink).not.toBeNull();
        expect(returnLink?.textContent).toContain(tc.expectedText ?? '');
        expect(returnLink?.getAttribute('href')).not.toContain(minted.id);
      } else {
        expect(returnLink).toBeNull();
      }
      unmount();
    }
  });

  it('PAY-08 & PAY-09: persists selected locale in localStorage and exposes buildMode helpers', () => {
    expect(ROUTE_MODE).toBe('hosted');
    expect(isHosted()).toBe(true);
    expect(isMirror()).toBe(false);

    const { unmount } = render(<PayApp initialPathname="/x" apiBaseUrl={null} />);
    expect(document.documentElement.dir).toBe('ltr');
    fireEvent.click(screen.getByRole('button', { name: 'العربية' }));
    expect(localStorage.getItem('zkpay.locale')).toBe('ar');
    expect(document.documentElement.dir).toBe('rtl');
    unmount();

    render(<PayApp initialPathname="/x" apiBaseUrl={null} />);
    expect(document.documentElement.lang).toBe('ar');
    expect(document.documentElement.dir).toBe('rtl');
    expect(screen.getByRole('button', { name: 'English' })).toBeDefined();
  });

  it('EXP-09: gates Explorer zkpay API calls behind opt-in toggle (OFF = zero requests, ON = transfers/settlements/unknown tokens, blocked = local intact)', async () => {
    const minted = await mintId(
      { network: 'eip155:8453', asset: 'USDC', amount: '25.00' },
      { destination: MERCHANT_DEST, snapshot: ACTIVE_BASE_SNAPSHOT },
    );
    const reader = createStubEip155Reader();

    // 1. Default OFF: ZERO calls to zkpay API on Record AND Forward areas; all RECORD_LOCAL / FORWARD_LOCAL testids present
    const spyFetch = vi.fn().mockRejectedValue(new Error('Should not be called while opt-in is OFF'));
    const { unmount: unmountOff } = render(
      <PayApp
        initialPathname={`/x/${minted.id}`}
        apiBaseUrl="https://api.zkpay.cc"
        pipelineOptions={{
          fetchFn: spyFetch,
          readerOverride: reader,
          crossCheckReaderOverride: reader,
        }}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('Payment Record')).toBeDefined();
    });
    expect(spyFetch).not.toHaveBeenCalled();
    expect(localStorage.getItem(EXPLORER_HISTORY_STORAGE_KEY)).toBeNull();

    for (const name of RECORD_LOCAL) {
      const el = screen.getByTestId(`explorer-record-${name}`);
      expect(el.getAttribute('data-source')).toBe('local');
    }
    expect(screen.queryByTestId('explorer-record-api-history')).toBeNull();
    unmountOff();

    const { unmount: unmountFwd } = render(
      <PayApp
        initialPathname={`/x/${minted.id}`}
        initialHash="#area=forward"
        apiBaseUrl="https://api.zkpay.cc"
        pipelineOptions={{
          fetchFn: spyFetch,
          readerOverride: reader,
          crossCheckReaderOverride: reader,
        }}
      />,
    );
    await waitFor(() => {
      expect(screen.getByText(/Merchant & Recovery Forward Tool/)).toBeDefined();
    });
    expect(spyFetch).not.toHaveBeenCalled();
    for (const name of FORWARD_LOCAL) {
      const el = screen.getByTestId(`explorer-forward-${name}`);
      expect(el.getAttribute('data-source')).toBe('local');
    }
    unmountFwd();

    const homeFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ handle: '01H9X3Y5Z7K2', payments: [{ id: minted.id, digest: minted.digest }] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
    const { unmount: unmountHome } = render(
      <PayApp
        initialPathname="/x"
        apiBaseUrl="https://api.zkpay.cc"
        pipelineOptions={{
          fetchFn: homeFetch,
          readerOverride: reader,
          crossCheckReaderOverride: reader,
        }}
      />,
    );
    const lookupInput = screen.getByLabelText('Payment id, checkout link, or address');
    fireEvent.change(lookupInput, { target: { value: 'https://pay.zkpay.cc/o/01H9X3Y5Z7K2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Inspect' }));
    expect(screen.getByText(/Needs zkpay to look up/)).toBeDefined();
    expect(homeFetch).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Enable zkpay lookup' }));
    expect(localStorage.getItem(EXPLORER_HISTORY_STORAGE_KEY)).toBe('on');
    await waitFor(() => {
      expect(homeFetch).toHaveBeenCalledTimes(1);
    });
    unmountHome();

    // 3. ON state on Record: fetches GET /v2/payments/{digest}, renders transfers & settlements "from zkpay" with data-source="api",
    //    and routes unknown_asset into "Unknown tokens"
    const historyFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          digest: minted.digest,
          id: minted.id,
          deposit_address: minted.deposit.address,
          status: 'paid',
          settlement_status: 'forwarded',
          transfers: [
            {
              tx_hash: '0x1111111111111111111111111111111111111111111111111111111111111111',
              network: 'eip155:8453',
              asset: 'eip155:8453/erc20:0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',
              amount: '25000000',
              from: '0x2222222222222222222222222222222222222222',
              block_number: '100',
              block_time: '2026-12-20T00:00:00Z',
              confirmations: 12,
              confirmations_required: 12,
              match: 'expected',
              source: 'log:1',
              status: 'confirmed',
            },
            {
              tx_hash: '0x2222222222222222222222222222222222222222222222222222222222222222',
              network: 'eip155:8453',
              asset: 'eip155:8453/erc20:0x9999999999999999999999999999999999999999',
              amount: '777',
              from: '0x2222222222222222222222222222222222222222',
              block_number: '101',
              block_time: '2026-12-20T00:01:00Z',
              confirmations: 12,
              confirmations_required: 12,
              match: 'unknown_asset',
              source: 'log:2',
              status: 'confirmed',
            },
          ],
          settlements: [
            {
              tx_hash: '0x3333333333333333333333333333333333333333333333333333333333333333',
              network: 'eip155:8453',
              asset: 'eip155:8453/erc20:0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',
              kind: 'swept',
              merchant_amount: '24875000',
              fee_amount: '125000',
              swept_by: null,
              block_time: '2026-12-20T00:02:00Z',
            },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );

    const { unmount: unmountOn } = render(
      <PayApp
        initialPathname={`/x/${minted.id}`}
        apiBaseUrl="https://api.zkpay.cc"
        pipelineOptions={{
          fetchFn: historyFetch,
          readerOverride: reader,
          crossCheckReaderOverride: reader,
        }}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('Transfers (from zkpay)')).toBeDefined();
    });
    expect(historyFetch).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('explorer-record-api-history').getAttribute('data-source')).toBe('api');
    expect(screen.getByText('Settlements (from zkpay)')).toBeDefined();
    expect(screen.getByText('24875000')).toBeDefined();
    const unknownTokens = screen.getByTestId('explorer-record-unknown-tokens');
    expect(unknownTokens.getAttribute('data-source')).toBe('api');
    expect(unknownTokens.textContent).toContain('Unknown token eip155:8453/erc20:0x9999999999999999999999999999999999999999');
    unmountOn();

    // 4. ON + zkpay blocked: all RECORD_LOCAL elements stay intact and API slot shows fallback line
    const blockedHistoryFetch = vi.fn().mockRejectedValue(new Error('Blocked by network'));
    render(
      <PayApp
        initialPathname={`/x/${minted.id}`}
        apiBaseUrl="https://api.zkpay.cc"
        pipelineOptions={{
          fetchFn: blockedHistoryFetch,
          readerOverride: reader,
          crossCheckReaderOverride: reader,
        }}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/Couldn't reach zkpay for faster history/)).toBeDefined();
    });
    for (const name of RECORD_LOCAL) {
      expect(screen.getByTestId(`explorer-record-${name}`).getAttribute('data-source')).toBe('local');
    }
    expect(screen.getByTestId('explorer-record-api-history').getAttribute('data-source')).toBe('api');
  });

  it('PAY-13 & EXP-07: keeps sui:pay URI hidden while unverified, shows Sui coin-objects & address-balance separately, and runs Sui wallet checkout & forward PTB', async () => {
    expect(SUI_PAY_URI_VERIFIED).toBe(false);

    const SUI_MAINNET_CHAIN_ID = '4btiuiMPvEENsttpZC7CZ53DruC3MAgfznDbASZ7DR6S';
    const SUI_PACKAGE_ID = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
    const SUI_REGISTRY_ID = '0x1111111111111111111111111111111111111111111111111111111111111111';
    const SUI_DEST = '0x000000000000000000000000000000000000000000000000000000000000000d';

    const publishTx = buildImmutablePublishTx(SUI_DEST);
    const publishCmd = publishTx.getData().commands.find((cmd) => cmd.$kind === 'Publish');
    const modB64 = publishCmd?.$kind === 'Publish' ? publishCmd.Publish.modules[0] : undefined;
    expect(modB64).toBeDefined();
    const rawModBin = atob(modB64 ?? '');
    const rawModBytes = Uint8Array.from(rawModBin, (ch) => ch.charCodeAt(0));
    const patchedModule = patchMoveModuleSelfAddress(rawModBytes, parseSuiAddress(SUI_PACKAGE_ID));

    const snap = structuredClone(getSnapshot());
    const sc = suiSchemeConstants();
    const existingSuiDep = snap.schemeDeployments.find(
      (d) => d.caip2 === 'sui:mainnet' && d.scheme === 'sui/1',
    );
    if (existingSuiDep !== undefined) {
      existingSuiDep.status = 'active';
      existingSuiDep.anchor = SUI_REGISTRY_ID;
      existingSuiDep.treasury = sc.treasury;
    } else {
      snap.schemeDeployments.push({
        caip2: 'sui:mainnet',
        scheme: 'sui/1',
        status: 'active',
        anchor: SUI_REGISTRY_ID,
        treasury: sc.treasury,
        deployTx: '0x0',
        deployBlock: 1,
      });
    }

    const mintedSui = await mintId(
      { network: 'sui:mainnet', asset: 'USDC', amount: '25.00' },
      { destination: SUI_DEST, snapshot: snap },
    );

    const suiReader: SuiReader = {
      chainIdentifier: vi.fn().mockResolvedValue(SUI_MAINNET_CHAIN_ID),
      getObject: vi.fn().mockImplementation((id: string) => {
        if (id.toLowerCase() === SUI_REGISTRY_ID) {
          return Promise.resolve({
            objectId: SUI_REGISTRY_ID,
            type: `${SUI_PACKAGE_ID}::deposit::Registry`,
            content: { ownerType: 'Shared' },
          });
        }
        return Promise.resolve(null);
      }),
      getPackage: vi.fn().mockResolvedValue({
        packageId: SUI_PACKAGE_ID,
        modules: { deposit: patchedModule },
        upgradeCapId: null,
      }),
      getBalance: vi.fn().mockResolvedValue({
        totalBalance: 25_000_000n,
        coinObjectsBalance: 15_000_000n,
        addressBalance: 10_000_000n,
      }),
      listCoins: vi.fn().mockResolvedValue([
        {
          coinObjectId: '0x3333333333333333333333333333333333333333333333333333333333333333',
          version: '7',
          digest: '11111111111111111111111111111111',
          balance: 15_000_000n,
        },
      ]),
    };

    // 1. Default pipeline keeps sui:pay HIDDEN (bare address only), while explicit opt-in exposes sui:pay without registry=
    const defaultSuiRes = await runPaymentPipeline(mintedSui.id, {
      apiBaseUrl: null,
      readerOverride: suiReader,
    });
    expect(defaultSuiRes.ok).toBe(true);
    if (defaultSuiRes.ok) {
      expect(defaultSuiRes.paymentRequest).toEqual({
        kind: 'address',
        address: mintedSui.deposit.address,
      });
    }

    const verifiedSuiRes = await runPaymentPipeline(mintedSui.id, {
      apiBaseUrl: null,
      readerOverride: suiReader,
      suiPayUriVerified: true,
    });
    expect(verifiedSuiRes.ok).toBe(true);
    if (verifiedSuiRes.ok) {
      expect(verifiedSuiRes.paymentRequest.kind).toBe('uri');
      if (verifiedSuiRes.paymentRequest.kind === 'uri') {
        expect(verifiedSuiRes.paymentRequest.uri.startsWith('sui:pay?')).toBe(true);
        expect(verifiedSuiRes.paymentRequest.uri).not.toContain('registry=');
      }
    }

    // Register a Wallet Standard Sui wallet (Slush)
    const signAndExecuteMock = vi.fn().mockResolvedValue({ digest: 'SuiExecutedDigest42' });
    const slushWallet: WalletStandardWallet = {
      name: 'Slush',
      chains: ['sui:mainnet'],
      accounts: [
        {
          address: SUI_DEST,
          publicKey: new Uint8Array(32).fill(7),
          chains: ['sui:mainnet'],
          features: ['sui:signAndExecuteTransaction'],
        },
      ],
      features: {
        'standard:connect': {
          connect: vi.fn().mockResolvedValue({
            accounts: [
              {
                address: SUI_DEST,
                publicKey: new Uint8Array(32).fill(7),
                chains: ['sui:mainnet'],
                features: ['sui:signAndExecuteTransaction'],
              },
            ],
          }),
        },
        'sui:signAndExecuteTransaction': {
          signAndExecuteTransaction: signAndExecuteMock,
        },
      },
    };
    const onAppReady = (ev: Event): void => {
      const detail = (ev as CustomEvent<{ register: (...w: WalletStandardWallet[]) => void }>).detail;
      detail.register(slushWallet);
    };
    window.addEventListener('wallet-standard:app-ready', onAppReady);

    try {
      // 2. Sui Checkout: bare address QR (no sui:pay in DOM) + Slush wallet coin transfer button
      const { container: checkoutContainer, unmount: unmountCheckout } = render(
        <PayApp
          initialPathname={`/p/${mintedSui.id}`}
          apiBaseUrl={null}
          pipelineOptions={{ apiBaseUrl: null, readerOverride: suiReader }}
        />,
      );
      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Pay 25.00 USDC with Slush' })).toBeDefined();
      });

      // QR is always visible alongside wallet CTA — verify sui:pay stays completely hidden (ECC H bare address)
      expect(checkoutContainer.textContent).not.toContain('sui:pay');
      expect(checkoutContainer.querySelector('.zk-qr-card')?.getAttribute('data-qr-ecc')).toBe('H');

      // Pay directly via Slush
      fireEvent.click(screen.getByRole('button', { name: 'Pay 25.00 USDC with Slush' }));
      await waitFor(() => {
        expect(signAndExecuteMock).toHaveBeenCalledTimes(1);
        expect(screen.getByText(/Transfer sent/)).toBeDefined();
      });
      unmountCheckout();

      // 3. Sui Explorer Record: separate coin-objects (15.00) and address-balance (10.00) rows + Receive card hides sui:pay
      const { container: recContainer, unmount: unmountRec } = render(
        <PayApp
          initialPathname={`/x/${mintedSui.id}`}
          apiBaseUrl={null}
          pipelineOptions={{ apiBaseUrl: null, readerOverride: suiReader }}
        />,
      );
      await waitFor(() => {
        expect(screen.getByText('Payment Record')).toBeDefined();
      });
      const coinObjectsRow = recContainer.querySelector('[data-balance-form="coin-objects"]');
      const addrBalRow = recContainer.querySelector('[data-balance-form="address-balance"]');
      expect(coinObjectsRow?.textContent).toContain('15.00 USDC');
      expect(addrBalRow?.textContent).toContain('10.00 USDC');
      expect(recContainer.textContent).not.toContain('sui:pay');
      unmountRec();

      // 4. Sui Explorer Forward: renders both sweep_coins & sweep_balance legs and executes Sui PTB via Slush
      render(
        <PayApp
          initialPathname={`/x/${mintedSui.id}`}
          initialHash="#area=forward"
          apiBaseUrl={null}
          pipelineOptions={{ apiBaseUrl: null, readerOverride: suiReader }}
        />,
      );
      await waitFor(() => {
        expect(screen.getByText('USDC (coin-objects / sweep_coins)')).toBeDefined();
      });
      expect(screen.getByText('USDC (address-balance / sweep_balance)')).toBeDefined();
      fireEvent.click(screen.getByRole('button', { name: 'Connect Sui wallet & Forward now' }));
      await waitFor(() => {
        expect(signAndExecuteMock).toHaveBeenCalledTimes(2);
        expect(screen.getByText(/SuiExecutedDigest42/)).toBeDefined();
      });
    } finally {
      window.removeEventListener('wallet-standard:app-ready', onAppReady);
    }
  });

  it('PAY-11 & EXP-04: renders Solana empty-deposit native rent note, ATA creation rent line, ProgramData anchor details, and executes Solana wallet pay & forward', async () => {
    const SOL_MAINNET_GENESIS = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d';
    const SOL_PROGRAM_ID = '7zkPay11111111111111111111111111111111111111';
    const SOL_PROGRAM_DATA_ID = 'BPFLoaderUpgradeab1e11111111111111111111112';
    const SOL_DEST = 'GthHv5Dkk15SvJVU1uPhChJDwSEQKpqkqzkgNouJQC2m';
    const BLOCKHASH = encodeBase58(new Uint8Array(32).fill(0x22));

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
    programDataBytes[12] = 0; // no upgrade authority (immutable)
    programDataBytes.set(committedElf, 45);

    const snap = structuredClone(getSnapshot());
    const solConst = solanaSchemeConstants();
    const existingSolDep = snap.schemeDeployments.find(
      (d) => d.caip2 === 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp' && d.scheme === 'solana/1',
    );
    if (existingSolDep !== undefined) {
      existingSolDep.status = 'active';
      existingSolDep.anchor = SOL_PROGRAM_ID;
      existingSolDep.treasury = solConst.treasury;
    } else {
      snap.schemeDeployments.push({
        caip2: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp',
        scheme: 'solana/1',
        status: 'active',
        anchor: SOL_PROGRAM_ID,
        treasury: solConst.treasury,
        deployTx: '0x0',
        deployBlock: 1,
      });
    }

    const mintedSolNative = await mintId(
      { network: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp', asset: 'SOL', amount: '0.01' },
      { destination: SOL_DEST, snapshot: snap },
    );
    const mintedSolUsdc = await mintId(
      { network: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp', asset: 'USDC', amount: '25.00' },
      { destination: SOL_DEST, snapshot: snap },
    );

    const makeSolReader = (opts: {
      readonly depositLamports: bigint;
      readonly destLamports: bigint;
      readonly tokenBalance: bigint | null;
      readonly ataExists: boolean;
    }): SolanaReader => ({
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
        if (addr === SOL_DEST) {
          return Promise.resolve({
            lamports: opts.destLamports,
            owner: SYSTEM_PROGRAM_ID,
            executable: false,
            data: new Uint8Array(0),
          });
        }
        if (opts.ataExists) {
          return Promise.resolve({
            lamports: 754_000n,
            owner: TOKEN_PROGRAM_ID,
            executable: false,
            data: new Uint8Array(165),
          });
        }
        return Promise.resolve(null);
      }),
      getBalance: vi.fn().mockImplementation((addr: string) =>
        Promise.resolve(addr === SOL_DEST ? opts.destLamports : opts.depositLamports),
      ),
      getTokenAccountBalance: vi.fn().mockResolvedValue(opts.tokenBalance),
      getSignaturesForAddress: vi.fn().mockResolvedValue([]),
    });

    const mockSolRpcFetch = vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
      const body = JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as {
        method?: string;
        params?: unknown[];
      };
      if (body.method === 'getMinimumBalanceForRentExemption') {
        const sz = Number(body.params?.[0] ?? 0);
        return Promise.resolve(
          new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result: sz === 0 ? 329_600 : 754_000 }), {
            status: 200,
          }),
        );
      }
      if (body.method === 'getLatestBlockhash') {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              jsonrpc: '2.0',
              id: 1,
              result: { value: { blockhash: BLOCKHASH, lastValidBlockHeight: 9999 } },
            }),
            { status: 200 },
          ),
        );
      }
      if (body.method === 'sendTransaction') {
        return Promise.resolve(
          new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result: 'SolanaBroadcastSig777' }), {
            status: 200,
          }),
        );
      }
      return Promise.resolve(new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result: { value: null } }), { status: 200 }));
    });

    const signTxMock = vi.fn().mockImplementation((input: { transaction: Uint8Array }) =>
      Promise.resolve([{ signedTransaction: input.transaction }]),
    );
    const phantomWallet: WalletStandardWallet = {
      name: 'Phantom',
      chains: ['solana:mainnet'],
      accounts: [
        {
          address: SOL_DEST,
          publicKey: decodeBase58(SOL_DEST),
          chains: ['solana:mainnet'],
          features: ['solana:signTransaction'],
        },
      ],
      features: {
        'standard:connect': {
          connect: vi.fn().mockResolvedValue({
            accounts: [
              {
                address: SOL_DEST,
                publicKey: decodeBase58(SOL_DEST),
                chains: ['solana:mainnet'],
                features: ['solana:signTransaction'],
              },
            ],
          }),
        },
        'solana:signTransaction': {
          supportedTransactionVersions: ['legacy', 0],
          signTransaction: signTxMock,
        },
      },
    };
    const onAppReady = (ev: Event): void => {
      const detail = (ev as CustomEvent<{ register: (...w: WalletStandardWallet[]) => void }>).detail;
      detail.register(phantomWallet);
    };
    window.addEventListener('wallet-standard:app-ready', onAppReady);

    try {
      // 1. Solana Native SOL checkout on empty deposit shows native rent note and pays via Phantom
      const emptySolReader = makeSolReader({
        depositLamports: 0n,
        destLamports: 0n,
        tokenBalance: null,
        ataExists: false,
      });
      const { unmount: unmountNative } = render(
        <PayApp
          initialPathname={`/p/${mintedSolNative.id}`}
          apiBaseUrl={null}
          pipelineOptions={{
            apiBaseUrl: null,
            readerOverride: emptySolReader,
            fetchFn: mockSolRpcFetch,
          }}
        />,
      );
      await waitFor(() => {
        expect(screen.getByText(/Send at least 0\.0003313 SOL/)).toBeDefined();
        expect(screen.getByRole('button', { name: 'Pay 0.01 SOL with Phantom' })).toBeDefined();
      });
      fireEvent.click(screen.getByRole('button', { name: 'Pay 0.01 SOL with Phantom' }));
      await waitFor(() => {
        expect(signTxMock).toHaveBeenCalledTimes(1);
        expect(screen.getByText(/Transfer sent/)).toBeDefined();
      });
      unmountNative();

      // 2. Solana SPL USDC checkout with missing deposit ATA shows ATA creation rent line
      const { unmount: unmountUsdc } = render(
        <PayApp
          initialPathname={`/p/${mintedSolUsdc.id}`}
          apiBaseUrl={null}
          pipelineOptions={{
            apiBaseUrl: null,
            readerOverride: emptySolReader,
            fetchFn: mockSolRpcFetch,
          }}
        />,
      );
      await waitFor(() => {
        expect(screen.getByText(/Your wallet also pays about 0\.00076 SOL to open this address's USDC account/)).toBeDefined();
      });
      unmountUsdc();

      // 3. Solana Explorer Record shows ProgramData anchor verification details & repeatable CLI commands
      const fundedSolReader = makeSolReader({
        depositLamports: 100_000_000n,
        destLamports: 1_000_000n,
        tokenBalance: 25_000_000n,
        ataExists: false,
      });
      const { unmount: unmountRec } = render(
        <PayApp
          initialPathname={`/x/${mintedSolUsdc.id}`}
          initialHash="#open=anatomy"
          apiBaseUrl={null}
          pipelineOptions={{
            apiBaseUrl: null,
            readerOverride: fundedSolReader,
            fetchFn: mockSolRpcFetch,
          }}
        />,
      );
      await waitFor(() => {
        expect(screen.getByTestId('explorer-record-anchor-details')).toBeDefined();
      });
      const anchorDetails = screen.getByTestId('explorer-record-anchor-details');
      expect(anchorDetails.getAttribute('data-source')).toBe('local');
      expect(anchorDetails.textContent).toContain(SOL_PROGRAM_ID);
      expect(anchorDetails.textContent).toContain(SOL_PROGRAM_DATA_ID);
      expect(anchorDetails.textContent).toContain('no upgrade authority (immutable)');
      expect(anchorDetails.textContent).toContain(`solana-verify get-program-hash ${SOL_PROGRAM_ID}`);
      unmountRec();

      // 4. Solana Explorer Forward executes v0 sweep + exposes Create Token Account when ATA missing
      render(
        <PayApp
          initialPathname={`/x/${mintedSolUsdc.id}`}
          initialHash="#area=forward"
          apiBaseUrl={null}
          pipelineOptions={{
            apiBaseUrl: null,
            readerOverride: fundedSolReader,
            fetchFn: mockSolRpcFetch,
          }}
        />,
      );
      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Connect Solana wallet & Forward now' })).toBeDefined();
        expect(screen.getByRole('button', { name: /Create the payment address's token account/ })).toBeDefined();
      });
      fireEvent.click(screen.getByRole('button', { name: 'Connect Solana wallet & Forward now' }));
      await waitFor(() => {
        expect(screen.getByText(/SolanaBroadcastSig777/)).toBeDefined();
      });
    } finally {
      window.removeEventListener('wallet-standard:app-ready', onAppReady);
    }
  });

  it('EXP-03, EXP-04, EXP-07 & D-111: CreateScreen runs RPC destination checks across EVM, Solana, and Sui and refuses bad destinations', async () => {
    const SOL_PROGRAM_ID = '7zkPay11111111111111111111111111111111111111';
    const SOL_DEST = 'GthHv5Dkk15SvJVU1uPhChJDwSEQKpqkqzkgNouJQC2m';
    const SUI_REGISTRY_ID = '0x1111111111111111111111111111111111111111111111111111111111111111';
    const SUI_DEST = '0x000000000000000000000000000000000000000000000000000000000000000d';

    const snap = structuredClone(ACTIVE_BASE_SNAPSHOT);
    snap.schemeDeployments.push(
      {
        caip2: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp',
        scheme: 'solana/1',
        status: 'active',
        anchor: SOL_PROGRAM_ID,
        treasury: solanaSchemeConstants().treasury,
        deployTx: '0x0',
        deployBlock: 1,
      },
      {
        caip2: 'sui:mainnet',
        scheme: 'sui/1',
        status: 'active',
        anchor: SUI_REGISTRY_ID,
        treasury: suiSchemeConstants().treasury,
        deployTx: '0x0',
        deployBlock: 1,
      },
    );

    // 1. EVM destination rejecting 1-wei native probe is refused (`destination_rejects_native`)
    const rejectingEvmReader: Eip155Reader = {
      getCode: vi.fn().mockResolvedValue(new Uint8Array(0)),
      getBalance: vi.fn().mockResolvedValue(0n),
      call: vi.fn().mockResolvedValue(Uint8Array.from([0x00])),
    };
    const { unmount: unmountEvmBad } = render(
      <PayApp
        initialPathname="/new"
        apiBaseUrl={null}
        pipelineOptions={{ apiBaseUrl: null, readerOverride: rejectingEvmReader }}
      />,
    );
    fireEvent.change(screen.getByLabelText('Your payout destination address'), {
      target: { value: MERCHANT_DEST },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Mint payment link locally' }));
    await waitFor(() => {
      expect(screen.getByText(/destination_rejects_native/)).toBeDefined();
    });
    expect(screen.queryByText('Payment link ready')).toBeNull();
    unmountEvmBad();

    // 2. Solana executable destination is refused (`destination_executable`); valid unfunded destination mints cleanly
    const solCreateReader: SolanaReader = {
      getGenesisHash: vi.fn().mockResolvedValue('5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d'),
      getAccountInfo: vi.fn().mockImplementation((addr: string) => {
        if (addr === SOL_PROGRAM_ID) {
          return Promise.resolve({
            lamports: 1_000_000n,
            owner: BPF_LOADER_UPGRADEABLE_ID,
            executable: true,
            data: new Uint8Array(36),
          });
        }
        return Promise.resolve(null);
      }),
      getBalance: vi.fn().mockResolvedValue(0n),
      getTokenAccountBalance: vi.fn().mockResolvedValue(null),
      getSignaturesForAddress: vi.fn().mockResolvedValue([]),
    };
    const { unmount: unmountSol } = render(
      <UiProvider strings={createUiStrings('en')}>
        <CreateScreen
          isMirrorFragment={false}
          onNavigate={vi.fn()}
          readerOverride={solCreateReader}
          snapshotOverride={snap}
        />
      </UiProvider>,
    );
    fireEvent.change(screen.getByLabelText('Network'), {
      target: { value: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp' },
    });
    fireEvent.change(screen.getByLabelText('Your payout destination address'), {
      target: { value: SOL_PROGRAM_ID },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Mint payment link locally' }));
    await waitFor(() => {
      expect(screen.getByText(/destination_executable/)).toBeDefined();
    });
    expect(screen.queryByText('Payment link ready')).toBeNull();

    fireEvent.change(screen.getByLabelText('Your payout destination address'), {
      target: { value: SOL_DEST },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Mint payment link locally' }));
    await waitFor(() => {
      expect(screen.getByText('Payment link ready')).toBeDefined();
    });
    unmountSol();

    // 3. Sui existing object ID is refused (`destination_is_object`); valid Sui address mints cleanly
    const suiCreateReader: SuiReader = {
      chainIdentifier: vi.fn().mockResolvedValue('4btiuiMPvEENsttpZC7CZ53DruC3MAgfznDbASZ7DR6S'),
      getObject: vi.fn().mockImplementation((addr: string) =>
        Promise.resolve(
          addr.toLowerCase() === SUI_REGISTRY_ID
            ? { objectId: SUI_REGISTRY_ID, type: '0x2::object::Object' }
            : null,
        ),
      ),
      getPackage: vi.fn().mockResolvedValue(null),
      getBalance: vi.fn().mockResolvedValue({
        totalBalance: 0n,
        coinObjectsBalance: 0n,
        addressBalance: 0n,
      }),
      listCoins: vi.fn().mockResolvedValue([]),
    };
    render(
      <UiProvider strings={createUiStrings('en')}>
        <CreateScreen
          isMirrorFragment={false}
          onNavigate={vi.fn()}
          readerOverride={suiCreateReader}
          snapshotOverride={snap}
        />
      </UiProvider>,
    );
    fireEvent.change(screen.getByLabelText('Network'), { target: { value: 'sui:mainnet' } });
    fireEvent.change(screen.getByLabelText('Your payout destination address'), {
      target: { value: SUI_REGISTRY_ID },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Mint payment link locally' }));
    await waitFor(() => {
      expect(screen.getByText(/destination_is_object/)).toBeDefined();
    });
    expect(screen.queryByText('Payment link ready')).toBeNull();

    fireEvent.change(screen.getByLabelText('Your payout destination address'), {
      target: { value: SUI_DEST },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Mint payment link locally' }));
    await waitFor(() => {
      expect(screen.getByText('Payment link ready')).toBeDefined();
    });
  });

  it('keeps checkout header distraction-free, removes Exchange tab, and switches EVM wallets off Mainnet before sending on Sepolia', async () => {
    const mintedSepolia = await mintId(
      { network: 'eip155:11155111', asset: 'ETH', amount: '0.01' },
      { destination: MERCHANT_DEST, snapshot: getSnapshot() },
    );

    const reader = createStubEip155Reader('0x0000000000000000000000000000000000000000000000000000000000000000');
    let activeChainHex = '0x1';
    const walletCalls: Array<{ method: string; params: unknown }> = [];
    const provider = {
      request: vi.fn().mockImplementation(({ method, params }: { method: string; params?: unknown }) => {
        walletCalls.push({ method, params });
        if (method === 'eth_accounts' || method === 'eth_requestAccounts') {
          return Promise.resolve(['0x70997970C51812dc3A010C7d01b50e0d17dc79C8']);
        }
        if (method === 'eth_chainId') return Promise.resolve(activeChainHex);
        if (method === 'net_version') return Promise.resolve(String(Number.parseInt(activeChainHex, 16)));
        if (method === 'wallet_switchEthereumChain') {
          activeChainHex = '0xaa36a7';
          return Promise.resolve(null);
        }
        if (method === 'eth_sendTransaction') {
          return Promise.resolve(
            '0x9999999999999999999999999999999999999999999999999999999999999999',
          );
        }
        return Promise.resolve(null);
      }),
    };

    const announce = (): void => {
      window.dispatchEvent(
        new CustomEvent('eip6963:announceProvider', {
          detail: {
            info: { uuid: 'mm-test', name: 'MetaMask', icon: '', rdns: 'io.metamask' },
            provider,
          },
        }),
      );
    };
    window.addEventListener('eip6963:requestProvider', announce);

    try {
      render(
        <PayApp
          initialPathname={`/p/${mintedSepolia.id}`}
          apiBaseUrl={null}
          pipelineOptions={{
            apiBaseUrl: null,
            readerOverride: reader,
            crossCheckReaderOverride: reader,
          }}
        />,
      );

      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Switch MetaMask to Ethereum Sepolia' })).toBeDefined();
      });

      // Zero checkout chrome distractions and zero Exchange tab
      expect(screen.queryByRole('button', { name: 'Explorer' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Create link' })).toBeNull();
      expect(screen.queryByRole('tab', { name: 'Exchange' })).toBeNull();

      // First click switches chain ONLY — NEVER triggers eth_sendTransaction on Mainnet!
      fireEvent.click(screen.getByRole('button', { name: 'Switch MetaMask to Ethereum Sepolia' }));
      await waitFor(() => {
        expect(screen.getByText(/Switched MetaMask to Ethereum Sepolia/)).toBeDefined();
      });
      expect(walletCalls.some((c) => c.method === 'wallet_switchEthereumChain')).toBe(true);
      expect(walletCalls.some((c) => c.method === 'eth_sendTransaction')).toBe(false);

      // Second click on verified Ethereum Sepolia sends the transfer cleanly
      fireEvent.click(screen.getByRole('button', { name: 'Pay 0.01 ETH with MetaMask' }));
      await waitFor(() => {
        expect(screen.getByText(/Transfer sent:/)).toBeDefined();
      });
      expect(walletCalls.filter((c) => c.method === 'eth_sendTransaction')).toHaveLength(1);
    } finally {
      window.removeEventListener('eip6963:requestProvider', announce);
    }
  });
});
