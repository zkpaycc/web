// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { schemeConstants as evmSchemeConstants } from '@zkpay/family-evm';
import { getSnapshot, type Snapshot } from '@zkpay/registry';
import { mintId, type Payment } from '@zkpay/sdk';
import type { Eip1193Provider } from '@zkpay/wallets';
import { privateKeyToAccount } from 'viem/accounts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DASHBOARD_APP_NAME,
  DashboardApiClient,
  DashboardApp,
  RegistrationMismatchError,
  assertRegistered,
  buildRecoveryKit,
  isPaymentDestinationPinned,
  parseDashboardLocation,
  verifyDestinationOwnerProof,
  type DestinationRecord,
  type MerchantProfile,
} from './index.ts';

afterEach(() => {
  cleanup();
});

const OWNER_ACCOUNT = privateKeyToAccount(
  '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80',
);
const PAYOUT_DEST = '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC';
const FOREIGN_DEST = '0x000000000000000000000000000000000000dEaD';

function buildActiveSnapshot(): Snapshot {
  const snap = structuredClone(getSnapshot());
  const c = evmSchemeConstants();
  for (const dep of snap.schemeDeployments) {
    if ((dep.caip2 === 'eip155:8453' || dep.caip2 === 'eip155:84532') && dep.scheme === 'eip155/1') {
      dep.status = 'active';
      dep.anchor = c.factory;
      dep.treasury = c.treasury;
    }
  }
  return snap;
}

const ACTIVE_SNAPSHOT = buildActiveSnapshot();

describe('@zkpay/dashboard (DASH-01..09, DASH-13, D-171, D-172, D-175)', () => {
  it('DASH-01: parses live and /test prefix routes accurately', () => {
    expect(DASHBOARD_APP_NAME).toBe('@zkpay/dashboard');

    const liveFwd = parseDashboardLocation('/forwards', '?limit=20');
    expect(liveFwd.testMode).toBe(false);
    expect(liveFwd.screen.kind).toBe('forwards');

    const testLinks = parseDashboardLocation('/test/links/new', '');
    expect(testLinks.testMode).toBe(true);
    expect(testLinks.screen.kind).toBe('links_new');

    const testPay = parseDashboardLocation('/test/payments/abcdef', '');
    expect(testPay.testMode).toBe(true);
    expect(testPay.screen.kind).toBe('payment_detail');
  });

  it('DASH-04 & D-172: verifies real EVM owner signature on active destination and asserts byte-for-byte registration', async () => {
    const caip10 = `eip155:8453:${PAYOUT_DEST}`;
    const actionMsg = `zkpay owner action: set destination ${caip10}`;
    const validSig = await OWNER_ACCOUNT.signMessage({ message: actionMsg });

    const validDest: DestinationRecord = {
      id: 'dest-1',
      family: 'eip155',
      destination: caip10,
      status: 'active',
      created_at: '2026-12-20T00:00:00Z',
      updated_at: '2026-12-20T00:00:00Z',
      signed_text: actionMsg,
      owner_signature: validSig,
    };

    expect(
      (await verifyDestinationOwnerProof(validDest, `eip155:8453:${OWNER_ACCOUNT.address}`)).ok,
    ).toBe(true);

    // Forged destination substitution fails local cryptographic owner check!
    const forgedDest: DestinationRecord = {
      ...validDest,
      destination: `eip155:8453:${FOREIGN_DEST}`,
    };
    expect(
      (await verifyDestinationOwnerProof(forgedDest, `eip155:8453:${OWNER_ACCOUNT.address}`)).ok,
    ).toBe(false);

    // Byte-for-byte assertRegistered passes on case variation, throws on 1-byte mismatch
    const minted = await mintId(
      { network: 'eip155:8453', asset: 'USDC', amount: '25.00' },
      { destination: PAYOUT_DEST, snapshot: ACTIVE_SNAPSHOT },
    );

    const validApiPayment = {
      id: minted.id,
      digest: minted.digest,
      ref: minted.ref,
      network: 'eip155:8453',
      asset: 'eip155:8453/erc20:0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
      destination: `eip155:8453:${PAYOUT_DEST.toLowerCase()}`,
      deposit_address: minted.deposit.address.toLowerCase(),
    } as unknown as Payment;
    expect(() => {
      assertRegistered(minted, validApiPayment);
    }).not.toThrow();

    const tamperedDeposit = {
      ...validApiPayment,
      deposit_address: FOREIGN_DEST,
    } as unknown as Payment;
    expect(() => {
      assertRegistered(minted, tamperedDeposit);
    }).toThrow(RegistrationMismatchError);

    expect(() => {
      assertRegistered(minted, { ...validApiPayment, digest: '00'.repeat(32) });
    }).toThrow(RegistrationMismatchError);
    expect(() => {
      assertRegistered(minted, { ...validApiPayment, ref: '00000-00000' });
    }).toThrow(RegistrationMismatchError);
    expect(() => {
      assertRegistered(minted, { ...validApiPayment, network: 'eip155:1' });
    }).toThrow(RegistrationMismatchError);
    expect(() => {
      assertRegistered(minted, { ...validApiPayment, asset: 'eip155:8453/slip44:60' });
    }).toThrow(RegistrationMismatchError);

    expect(isPaymentDestinationPinned(minted.id, [validDest])).toBe(true);
    expect(isPaymentDestinationPinned(minted.id, [forgedDest])).toBe(false);
  });

  it('DASH-01 (code review #101): latest-wins abortable client cancels superseded slot request', async () => {
    let firstAborted = false;
    const mockFetch = vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
      if (mockFetch.mock.calls.length === 1) {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            firstAborted = true;
            reject(new DOMException('Aborted', 'AbortError'));
          });
        });
      }
      return Promise.resolve(
        new Response(JSON.stringify({ data: [], next_cursor: null }), { status: 200 }),
      );
    });

    const client = new DashboardApiClient({
      baseUrl: 'https://api.zkpay.cc',
      token: 'jwt-1',
      fetchFn: mockFetch,
    });

    const p1 = client.listPayments(new URLSearchParams({ status: 'waiting' }), true).catch(() => 'aborted');
    const p2 = client.listPayments(new URLSearchParams({ status: 'paid' }), true);

    expect(await p1).toBe('aborted');
    expect(firstAborted).toBe(true);
    expect((await p2).data).toEqual([]);
  });

  it('DASH-01 (code review #60), DASH-03 & DASH-09: staff hides edit controls, wallet disconnect logs out, and Forwards ledger reconciles gross = fee + net', async () => {
    const listeners = new Map<string, (...args: unknown[]) => void>();
    const fakeProvider: Eip1193Provider = {
      request: vi.fn(),
      on: (ev, fn) => {
        listeners.set(ev, fn);
      },
      removeListener: (ev) => {
        listeners.delete(ev);
      },
    };

    let loggedOut = false;
    const mockFetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith('/v2/auth/session') && init?.method === 'DELETE') {
        loggedOut = true;
        return Promise.resolve(new Response(null, { status: 204 }));
      }
      if (url.includes('/v2/forwards')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: [
                {
                  tx_hash: '0xabc1234567890000000000000000000000000000000000000000000000000001',
                  network: 'eip155:8453',
                  asset: 'eip155:8453/erc20:0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',
                  destination: `eip155:8453:${PAYOUT_DEST}`,
                  gross_amount: '100000000',
                  fee_amount: '500000',
                  net_amount: '99500000',
                  swept_by: null,
                  block_time: '2026-12-20T00:00:00Z',
                  payments: [
                    {
                      id: 'zkpay1qtestpaymentid0000000000000000000000000000000000000000000000',
                      digest: 'aa'.repeat(32),
                      ref: '7W301-Z651K',
                      merchant_reference: 'inv-1',
                    },
                  ],
                },
              ],
              next_cursor: null,
            }),
            { status: 200 },
          ),
        );
      }
      if (url.includes('/v2/payments')) {
        return Promise.resolve(new Response(JSON.stringify({ data: [], next_cursor: null }), { status: 200 }));
      }
      return Promise.resolve(new Response(JSON.stringify({ data: [], next_cursor: null }), { status: 200 }));
    });

    const staffMerchant: MerchantProfile = {
      id: 'm-1',
      display_name: 'Acme',
      owner_wallet: `eip155:8453:${OWNER_ACCOUNT.address}`,
      role: 'staff',
      alert_email: null,
      created_at: '2026-12-20T00:00:00Z',
    };

    render(
      <DashboardApp
        initialPath="/forwards"
        initialSession={{
          token: 'staff-jwt',
          account: `eip155:8453:${OWNER_ACCOUNT.address}`,
          family: 'eip155',
        }}
        initialMerchant={staffMerchant}
        fetchFn={mockFetch}
        evmProviderOverride={fakeProvider}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('Forwards (Payouts) Reconciliation Ledger')).toBeDefined();
    });
    expect(screen.getByText('99500000')).toBeDefined();
    expect(screen.getByText('500000')).toBeDefined();

    // Navigate to Destinations as staff -> edit button MUST be hidden
    fireEvent.click(screen.getByRole('button', { name: 'Destinations' }));
    expect(screen.queryByRole('button', { name: /Save immediately/ })).toBeNull();

    // Wallet disconnect triggers DELETE /v2/auth/session and lands on /signin (`DASH-01`)
    listeners.get('disconnect')?.();
    await waitFor(() => {
      expect(loggedOut).toBe(true);
      expect(screen.getByText('Sign in to zkpay Dashboard')).toBeDefined();
    });
  });

  it('DASH-08: builds offline Recovery Kit with ids.jsonl, recover.md, and SHA-256 MANIFEST.json', async () => {
    const minted = await mintId(
      { network: 'eip155:8453', asset: 'USDC', amount: '50.00' },
      { destination: PAYOUT_DEST, snapshot: ACTIVE_SNAPSHOT },
    );
    const kit = await buildRecoveryKit('Acme Store', [
      {
        id: minted.id,
        digest: minted.digest,
        ref: minted.ref,
        network: 'eip155:8453',
        asset: 'eip155:8453/erc20:0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',
        deposit_address: minted.deposit.address,
        destination: `eip155:8453:${PAYOUT_DEST}`,
        owner: {
          merchant_reference: 'inv-42',
          deliveries_url: '/v2/events',
          order_customer: null,
          refund_tx_hash: null,
          registered_via: 'api_key:test',
          resolution: null,
        },
        created_at: '2026-12-20T00:00:00Z',
      } as unknown as Payment,
    ]);
    expect(kit.idsJsonl).toContain(minted.id);
    expect(kit.recoverMd).toContain('npx zkpay-recover sweep');
    const manifest = JSON.parse(kit.manifestJson) as { count: number; files: Record<string, { sha256: string }> };
    expect(manifest.count).toBe(1);
    expect(manifest.files['ids.jsonl']?.sha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it('invokes default globalThis.fetch without binding DashboardApiClient as this (prevents browser Illegal invocation)', async () => {
    const origFetch = globalThis.fetch;
    const strictFetch: typeof fetch = function (this: unknown): Promise<Response> {
      if (this !== undefined && this !== globalThis) {
        return Promise.reject(new TypeError("Failed to execute 'fetch' on 'Window': Illegal invocation"));
      }
      return Promise.resolve(new Response(JSON.stringify({ data: [], next_cursor: null }), { status: 200 }));
    };
    globalThis.fetch = strictFetch;
    try {
      const client = new DashboardApiClient({ baseUrl: 'https://api.zkpay.cc', token: 'jwt-1' });
      const res = await client.listDestinations();
      expect(res.data).toEqual([]);
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});
