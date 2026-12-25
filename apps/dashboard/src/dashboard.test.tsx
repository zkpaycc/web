// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { decodeId, paymentRef } from '@zkpay/core';
import { schemeConstants as evmSchemeConstants } from '@zkpay/sdk/evm';
import { createUiStrings } from '@zkpay/i18n';
import { getSnapshot, type Snapshot } from '@zkpay/registry';
import type { Payment } from '@zkpay/sdk';
import { mintId } from '@zkpay/sdk/mint';
import { UiProvider } from '@zkpay/ui';
import type { Eip1193Provider } from '@zkpay/wallets';
import { hexToBytes } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dependencies } from '../package.json' with { type: 'json' };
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
  type DashboardSession,
  type DestinationRecord,
  type MerchantProfile,
  type WebhookEndpointRow,
} from './index.ts';
import { LinksScreen } from './screens/LinksScreen.tsx';
import { DestinationsScreen, WebhooksScreen } from './screens/OperationsScreens.tsx';
import { PaymentDetailScreen } from './screens/PaymentsAndForwards.tsx';
import { OnboardingScreen } from './screens/SignInAndOnboarding.tsx';

afterEach(() => {
  cleanup();
});

const OWNER_ACCOUNT = privateKeyToAccount(
  '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80',
);
const MERCHANT_DEST = '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC';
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

const OWNER_CAIP10 = `eip155:8453:${OWNER_ACCOUNT.address}`;
const OWNER_SESSION: DashboardSession = {
  token: 'owner-jwt',
  account: OWNER_CAIP10,
  family: 'eip155',
};
const OWNER_MERCHANT: MerchantProfile = {
  id: 'm-1',
  display_name: 'Acme',
  owner_wallet: OWNER_CAIP10,
  role: 'owner',
  created_at: '2026-12-20T00:00:00Z',
};

const OLD_ADDRESS: DestinationRecord = {
  id: 'dest-old',
  family: 'eip155',
  destination: `eip155:8453:${FOREIGN_DEST}`,
  status: 'active',
  signed_text: null,
  owner_signature: '0x',
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
};

type StubRoute = (init: RequestInit | undefined) => { readonly status?: number; readonly body: unknown };

function stubApi(routes: Readonly<Record<string, StubRoute>>) {
  return vi.fn<typeof fetch>().mockImplementation((input, init) => {
    const { pathname } = new URL(input as string);
    const route = routes[`${init?.method ?? 'GET'} ${pathname}`];
    const { status = 200, body } = route?.(init) ?? { body: { data: [], next_cursor: null } };
    return Promise.resolve(new Response(JSON.stringify(body), { status }));
  });
}

function parseBody(init: RequestInit | undefined): Record<string, unknown> {
  return JSON.parse(init?.body as string) as Record<string, unknown>;
}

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
    const caip10 = `eip155:8453:${MERCHANT_DEST}`;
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
      { network: 'eip155:8453', asset: 'USDC', amount: 25_000_000n },
      { destination: MERCHANT_DEST, snapshot: ACTIVE_SNAPSHOT },
    );

    const validApiPayment = {
      id: minted.id,
      digest: minted.digest,
      ref: minted.ref,
      network: 'eip155:8453',
      asset: 'eip155:8453/erc20:0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
      destination: `eip155:8453:${MERCHANT_DEST.toLowerCase()}`,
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
                  destination: `eip155:8453:${MERCHANT_DEST}`,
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
                      reference_id: 'inv-1',
                    },
                    { id: 'zkpay1null', digest: 'bb'.repeat(32), ref: 'AB12C-DE34F', reference_id: null },
                    { id: 'zkpay1absent', digest: 'cc'.repeat(32), ref: 'GH56J-KM78N' },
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
      expect(screen.getByRole('heading', { name: 'Forwards' })).toBeDefined();
    });
    expect(screen.getByText('99500000')).toBeDefined();
    expect(screen.getByText('500000')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: '3 payment(s)' }));
    for (const name of ['7W301-Z651K (inv-1)', 'AB12C-DE34F', 'GH56J-KM78N']) {
      expect(screen.getByRole('link', { name })).toBeDefined();
    }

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
      { network: 'eip155:8453', asset: 'USDC', amount: 50_000_000n },
      { destination: MERCHANT_DEST, snapshot: ACTIVE_SNAPSHOT },
    );
    const kit = await buildRecoveryKit('Acme Store', [
      {
        id: minted.id,
        digest: minted.digest,
        ref: minted.ref,
        network: 'eip155:8453',
        asset: 'eip155:8453/erc20:0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',
        deposit_address: minted.deposit.address,
        destination: `eip155:8453:${MERCHANT_DEST}`,
        owner: {
          reference_id: 'inv-42',
          deliveries_url: '/v2/events',
          order_customer: null,
          refund_tx_hash: null,
          registered_via: 'api_key:test',
          resolution: null,
        },
        created_at: '2026-12-20T00:00:00Z',
      } as unknown as Payment,
    ]);
    expect(JSON.parse(kit.idsJsonl)).toMatchObject({ id: minted.id, reference_id: 'inv-42' });
    expect(kit.recoverMd).toContain(`npx zkpay-recover@${dependencies['@zkpay/sdk']} balances <id>`);
    expect(kit.recoverMd).toContain(`npx zkpay-recover@${dependencies['@zkpay/sdk']} sweep <id>`);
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

  it('shows the logo before anyone signs in', () => {
    render(<DashboardApp initialPath="/signin" fetchFn={stubApi({})} />);

    expect(screen.getByRole('img', { name: 'zkpay' })).toBeDefined();
  });

  it.each([
    ['before anyone signs in', '/signin', {}],
    ['after sign-in', '/settings/payments', { initialSession: OWNER_SESSION, initialMerchant: OWNER_MERCHANT }],
  ])('links to the terms, privacy and support pages %s', (_when, initialPath, signedIn) => {
    render(<DashboardApp initialPath={initialPath} {...signedIn} fetchFn={stubApi({})} />);

    const links = within(screen.getByRole('contentinfo')).getAllByRole('link');
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      'https://zkpay.cc/terms',
      'https://zkpay.cc/privacy',
      'https://zkpay.cc/support',
    ]);
  });

  describe('onboarding', () => {
    const announceWallet = (): void => {
      const provider: Eip1193Provider = {
        request: ({ method }) =>
          Promise.resolve(
            { eth_requestAccounts: [OWNER_ACCOUNT.address], eth_chainId: '0x2105', personal_sign: '0x01' }[method],
          ),
      };
      window.dispatchEvent(
        new CustomEvent('eip6963:announceProvider', {
          detail: { info: { uuid: 'w-1', name: 'Test Wallet', rdns: 'test.wallet', icon: '' }, provider },
        }),
      );
    };

    beforeEach(() => {
      window.addEventListener('eip6963:requestProvider', announceWallet);
    });

    afterEach(() => {
      window.removeEventListener('eip6963:requestProvider', announceWallet);
    });

    it('creates a merchant from a display name only, with no email field', async () => {
      let created: Record<string, unknown> | undefined;
      const fetchFn = stubApi({
        'GET /v2/auth/nonce': () => ({ body: { nonce: 'nonce12345678' } }),
        'POST /v2/auth/session': () => ({ body: { token: 'owner-jwt', account: OWNER_CAIP10 } }),
        'GET /v2/merchants/me': () => ({ status: 404, body: { error: { code: 'not_found', message: 'none' } } }),
        'POST /v2/merchants': (init) => {
          created = parseBody(init);
          return { body: OWNER_MERCHANT };
        },
      });
      render(<DashboardApp initialPath="/signin" fetchFn={fetchFn} />);

      fireEvent.click(screen.getByRole('button', { name: /EVM wallet/ }));
      const nameField = await screen.findByLabelText('Business or display name');
      expect(screen.getAllByRole('textbox')).toEqual([nameField]);

      fireEvent.change(nameField, { target: { value: 'Acme' } });
      fireEvent.click(screen.getByRole('button', { name: 'Create merchant account' }));
      await waitFor(() => {
        expect(created).toEqual({ display_name: 'Acme' });
      });
    });

    it('shows why the API refuses a destination, before the wallet signs anything', async () => {
      const reason = 'This address refused a 1 wei test payment.';
      let requested: Record<string, unknown> | undefined;
      const signAction = vi.fn();
      const fetchFn = stubApi({
        'POST /v2/auth/actions': (init) => {
          requested = parseBody(init);
          return {
            status: 422,
            body: { error: { code: 'destination_rejects_native', message: reason } },
          };
        },
      });
      render(
        <UiProvider strings={createUiStrings('en')}>
          <OnboardingScreen
            api={new DashboardApiClient({ baseUrl: 'https://api.zkpay.cc', fetchFn })}
            session={OWNER_SESSION}
            payHost="https://pay.zkpay.cc"
            onSignAction={signAction}
            onNavigate={vi.fn()}
          />
        </UiProvider>,
      );

      fireEvent.click(screen.getByRole('button', { name: /Confirm destinations/ }));

      await screen.findByText(reason);
      expect(requested).toEqual({
        action: 'onboarding.setup',
        params: {
          destinations: [{ family: 'eip155', destination: OWNER_CAIP10 }],
          create_starter_keys: true,
        },
      });
      expect(signAction).not.toHaveBeenCalled();
    });
  });

  describe('webhooks', () => {
    it('shows the account id that the receiver needs, and puts it in the sample', () => {
      render(
        <UiProvider strings={createUiStrings('en')}>
          <WebhooksScreen
            api={new DashboardApiClient({ baseUrl: 'https://api.zkpay.cc', token: 't', fetchFn: stubApi({}) })}
            merchantId="m-1"
            isOwner
            onSignAction={() => Promise.resolve('0x')}
          />
        </UiProvider>,
      );
      expect(screen.getByText('m-1')).toBeDefined();
      const sample = screen.getByText(/verifyWebhook\(/).textContent;
      expect(sample).toContain('expectedMerchantId: "m-1"');
      expect(sample).toContain("event.type === 'payment.confirmed' && payment !== undefined && isPaid(payment)");
    });
  });

  describe('payment links', () => {
    const destination = `eip155:8453:${MERCHANT_DEST}`;
    const ownPayment = {
      id: 'zkpay1own',
      ref: 'AB12C-DE34F',
      kind: 'single',
      status: 'waiting',
      deposit_address: MERCHANT_DEST,
      transfers: [],
    };
    let sent: Record<string, unknown>[];

    beforeEach(() => {
      sent = [];
    });

    /** Answers as the API does: it refuses a one-time payment that has no amount. */
    const registering =
      (extra: Record<string, unknown> = {}): StubRoute =>
      (init) => {
        const body = parseBody(init);
        sent.push(body);
        const hasAmount = decodeId(body['id'] as string).terms.amount !== undefined;
        if (body['kind'] === 'single' && !hasAmount) {
          const message = 'Kind "single" requires an amount term in the payment ID.';
          return { status: 422, body: { error: { code: 'kind_not_supported', message } } };
        }
        const digest = new Headers(init?.headers).get('idempotency-key') ?? '';
        return {
          body: {
            ...body,
            digest,
            ref: paymentRef(hexToBytes(`0x${digest}`)),
            destination,
            owner: { reference_id: body['reference_id'] ?? null },
            ...extra,
          },
        };
      };

    const renderLinks = async (
      routes: Readonly<Record<string, StubRoute>>,
      createMode = true,
      signedDestination = destination,
    ): Promise<ReturnType<typeof stubApi>> => {
      const signedText = `zkpay owner action: set destination ${signedDestination}`;
      const fetchFn = stubApi(routes);
      const activeDestination: DestinationRecord = {
        id: 'dest-1',
        family: 'eip155',
        destination,
        status: 'active',
        signed_text: signedText,
        owner_signature: await OWNER_ACCOUNT.signMessage({ message: signedText }),
        created_at: '2026-12-20T00:00:00Z',
        updated_at: '2026-12-20T00:00:00Z',
      };
      render(
        <UiProvider strings={createUiStrings('en')}>
          <LinksScreen
            api={new DashboardApiClient({ baseUrl: 'https://api.zkpay.cc', token: 'owner-jwt', fetchFn })}
            merchant={OWNER_MERCHANT}
            destinations={[activeDestination]}
            testMode={false}
            payHost="pay.zkpay.cc"
            createMode={createMode}
            snapshotOverride={ACTIVE_SNAPSHOT}
            onNavigate={() => {}}
          />
        </UiProvider>,
      );
      return fetchFn;
    };

    const create = (): void => {
      fireEvent.click(screen.getByRole('button', { name: /Mint & register link|Try again/ }));
    };

    const mintedTerms = (index = 0) => decodeId(sent[index]?.['id'] as string).terms;

    it('lists payments with the full checkout link of each', async () => {
      const fetchFn = await renderLinks(
        { 'GET /v2/payments': () => ({ body: { data: [ownPayment], next_cursor: null } }) },
        false,
      );
      await screen.findByText('Copy checkout link');
      expect(screen.getByText('waiting')).toBeDefined();
      expect(fetchFn).toHaveBeenCalledOnce();
      expect(fetchFn.mock.calls[0]?.[0]).toBe('https://api.zkpay.cc/v2/payments?livemode=true');
    });

    it('says so when the list cannot be loaded', async () => {
      await renderLinks(
        { 'GET /v2/payments': () => ({ status: 500, body: { error: { code: 'x', message: 'Down' } } }) },
        false,
      );
      expect(await screen.findByText('Down')).toBeDefined();
    });

    describe('before the main networks are open', () => {
      const beforeMainnet = (): Snapshot => {
        const snapshot = structuredClone(getSnapshot());
        const testnets = new Set(snapshot.networks.filter((n) => n.testnet).map((n) => n.caip2));
        for (const deployment of snapshot.schemeDeployments) {
          if (!testnets.has(deployment.caip2)) deployment.status = 'planned';
        }
        return snapshot;
      };

      const renderForm = (testMode: boolean, onNavigate: (path: string) => void = () => {}): void => {
        render(
          <UiProvider strings={createUiStrings('en')}>
            <LinksScreen
              api={new DashboardApiClient({ baseUrl: 'https://api.zkpay.cc', token: 'owner-jwt', fetchFn: stubApi({}) })}
              merchant={OWNER_MERCHANT}
              destinations={[]}
              testMode={testMode}
              payHost="pay.zkpay.cc"
              createMode
              snapshotOverride={beforeMainnet()}
              onNavigate={onNavigate}
            />
          </UiProvider>,
        );
      };

      it('leads from live mode to test mode', () => {
        const onNavigate = vi.fn();
        renderForm(false, onNavigate);
        fireEvent.click(screen.getByRole('button', { name: 'Switch to test mode' }));

        expect(screen.queryByLabelText(/^Network/)).toBeNull();
        expect(onNavigate).toHaveBeenCalledWith('/test/links/new');
      });

      it('starts test mode with 10 USDC, which one drop of test USDC can pay twice', () => {
        renderForm(true);

        expect(screen.getByLabelText<HTMLSelectElement>(/^Network/).value).toBe('eip155:84532');
        expect(screen.getByLabelText<HTMLSelectElement>('Asset').value).toBe('USDC');
        expect(screen.getByLabelText<HTMLInputElement>('Amount (USDC)').value).toBe('10.00');
      });

      it('suggests no amount for a coin that is not worth a dollar', () => {
        renderForm(true);
        fireEvent.change(screen.getByLabelText(/^Network/), { target: { value: 'eip155:97' } });

        expect(screen.getByLabelText<HTMLInputElement>('Amount (tBNB)').value).toBe('');
      });
    });

    it('lists only the networks that are open', async () => {
      await renderLinks({});

      const open = ACTIVE_SNAPSHOT.schemeDeployments.filter(({ status }) => status === 'active').map(({ caip2 }) => caip2);
      const listed = [...screen.getByLabelText<HTMLSelectElement>(/^Network/).options].map(({ value }) => value);
      expect(listed).not.toEqual([]);
      expect(listed.filter((caip2) => !open.includes(caip2))).toEqual([]);
    });

    it('registers the typed amount in smallest units and calls no other endpoint', async () => {
      const fetchFn = await renderLinks({ 'POST /v2/payments': registering() });
      fireEvent.change(screen.getByLabelText('Amount (USDC)'), { target: { value: '12.5' } });
      create();

      await screen.findByText('Share payment link');
      expect(screen.getByText('Takes 12.5 USDC on Base')).toBeDefined();
      expect(mintedTerms().amount).toBe(12_500_000n);
      expect(sent[0]).not.toHaveProperty('kind');
      expect(fetchFn).toHaveBeenCalledOnce();
    });

    it('creates a link for any amount when the amount is empty', async () => {
      await renderLinks({ 'POST /v2/payments': registering() });
      fireEvent.change(screen.getByLabelText('Amount (USDC)'), { target: { value: ' ' } });
      create();

      expect(await screen.findByText('Takes any amount of USDC on Base')).toBeDefined();
      expect(mintedTerms().amount).toBeUndefined();
      expect(sent[0]).not.toHaveProperty('kind');
    });

    it.each([
      ['1,000', /plain digits/],
      ['0', /greater than zero/],
      ['1.0000001', /at most 6 decimals/],
    ])('registers nothing for the amount "%s"', async (typed, reason) => {
      const fetchFn = await renderLinks({ 'POST /v2/payments': registering() });
      fireEvent.change(screen.getByLabelText('Amount (USDC)'), { target: { value: typed } });
      create();

      expect(await screen.findByText(reason)).toBeDefined();
      expect(fetchFn).not.toHaveBeenCalled();
    });

    it('creates a reusable link for a native coin, without an amount', async () => {
      await renderLinks({ 'POST /v2/payments': registering() });
      fireEvent.click(screen.getByRole('radio', { name: /Reusable/ }));
      fireEvent.change(screen.getByLabelText('Asset'), { target: { value: 'ETH' } });
      create();

      await screen.findByText('Share payment link');
      expect(mintedTerms().amount).toBeUndefined();
      expect(sent[0]).toMatchObject({ kind: 'reusable' });
    });

    it('shows the warnings that the API returns for the new payment', async () => {
      const message = 'A payment this small waits at its address until more arrives.';
      await renderLinks({
        'POST /v2/payments': registering({ warnings: [{ code: 'below_sweep_threshold', message }] }),
      });
      create();
      expect(await screen.findByText(message)).toBeDefined();
    });

    it('shows no warning when the API returns none', async () => {
      await renderLinks({ 'POST /v2/payments': registering() });
      create();
      await screen.findByText('Share payment link');
      expect(screen.queryByText(/waits at its address/)).toBeNull();
    });

    it('sends the same payment again after a failed attempt', async () => {
      let attempts = 0;
      await renderLinks({
        'POST /v2/payments': (init) => {
          attempts += 1;
          if (attempts > 1) return registering()(init);
          sent.push(parseBody(init));
          return { status: 503, body: { error: { code: 'unavailable', message: 'Busy' } } };
        },
      });
      create();
      await screen.findByText('Busy');
      create();
      await screen.findByText('Share payment link');
      expect(sent).toHaveLength(2);
      expect(sent[1]).toEqual(sent[0]);
    });

    it('sends a new payment when the amount changes after a failed attempt', async () => {
      await renderLinks({
        'POST /v2/payments': (init) => {
          sent.push(parseBody(init));
          return { status: 503, body: { error: { code: 'unavailable', message: 'Busy' } } };
        },
      });
      create();
      await screen.findByText('Busy');
      fireEvent.change(screen.getByLabelText('Amount (USDC)'), { target: { value: '30' } });
      create();
      await waitFor(() => {
        expect(sent).toHaveLength(2);
      });
      expect(mintedTerms(1).amount).toBe(30_000_000n);
    });

    it('creates nothing for a destination that the owner wallet did not sign', async () => {
      const fetchFn = await renderLinks(
        { 'POST /v2/payments': registering() },
        true,
        `eip155:8453:${FOREIGN_DEST}`,
      );
      create();
      expect(await screen.findByText(/owner-signature check failed/)).toBeDefined();
      expect(fetchFn).not.toHaveBeenCalled();
    });

    it('shares no link when the API answers with another destination', async () => {
      await renderLinks({
        'POST /v2/payments': registering({ destination: `eip155:8453:${FOREIGN_DEST}` }),
      });
      create();
      expect(await screen.findByText(/API response mismatch on destination/)).toBeDefined();
      expect(screen.queryByText('Share payment link')).toBeNull();
    });

    describe('per customer', () => {
      const customerPayment = async (
        params: Partial<Parameters<typeof mintId>[0]> = {},
        payTo = MERCHANT_DEST,
        reference = 'customer:cust_1',
      ) => {
        const minted = await mintId(
          { network: 'eip155:8453', asset: 'USDC', ...params },
          { destination: payTo, snapshot: ACTIVE_SNAPSHOT },
        );
        return {
          ...ownPayment,
          id: minted.id,
          deposit_address: minted.deposit.address,
          owner: { reference_id: reference },
        };
      };

      const createForCustomer = async (
        existing: readonly unknown[],
        register: StubRoute = registering(),
        assetSymbol = 'USDC',
      ): Promise<ReturnType<typeof stubApi>> => {
        const fetchFn = await renderLinks({
          'GET /v2/payments': () => ({ body: { data: existing, next_cursor: null } }),
          'POST /v2/payments': register,
        });
        fireEvent.click(screen.getByRole('radio', { name: /Per-customer/ }));
        fireEvent.change(screen.getByLabelText('Asset'), { target: { value: assetSymbol } });
        fireEvent.change(screen.getByLabelText(/Customer reference/), { target: { value: 'cust_1' } });
        create();
        return fetchFn;
      };

      it('registers a new customer under customer:<ref>', async () => {
        await createForCustomer([]);
        expect(await screen.findByText('Takes any amount of USDC on Base')).toBeDefined();
        expect(sent[0]).toMatchObject({ kind: 'per_customer', reference_id: 'customer:cust_1' });
      });

      it('opens the existing payment of a customer instead of creating a second one', async () => {
        const existing = await customerPayment();
        const fetchFn = await createForCustomer([await customerPayment({ asset: 'ETH' }), existing]);

        expect(await screen.findByText('Takes any amount of USDC on Base')).toBeDefined();
        expect(sent).toEqual([]);
        fireEvent.click(screen.getByRole('button', { name: createUiStrings('en').showAll }));
        expect(screen.getByText(existing.id)).toBeDefined();
        const listUrl = new URL(fetchFn.mock.calls[0]?.[0] as string);
        expect(listUrl.searchParams.get('reference_id')).toBe('customer:cust_1');
      });

      it.each([
        ['of another customer', () => customerPayment({}, MERCHANT_DEST, 'customer:cust_2')],
        ['for another asset', () => customerPayment({ asset: 'ETH' })],
        ['to a wallet that is not the active destination', () => customerPayment({}, FOREIGN_DEST)],
        ['of a fixed amount', () => customerPayment({ amount: 5_000_000n })],
        ['with an unreadable id', async () => ({ ...(await customerPayment()), id: 'zkpay1own' })],
      ])('does not open a payment %s', async (_name, buildPayment) => {
        await createForCustomer([await buildPayment()]);
        await screen.findByText('Share payment link');
        expect(sent).toHaveLength(1);
      });

      it('does not open a payment of the same coin on another network', async () => {
        const onTestnet = await customerPayment({ network: 'eip155:84532', asset: 'ETH' });
        await createForCustomer([onTestnet], registering(), 'ETH');
        expect(await screen.findByText('Takes any amount of ETH on Base')).toBeDefined();
        expect(sent).toHaveLength(1);
      });

      it.each([
        ['no owner fields', {}],
        ['an owner without the reference', { owner: {} }],
        ['another reference', { owner: { reference_id: 'customer:cust_2' } }],
      ])('shares no link when the API answers with %s', async (_name, answer) => {
        await createForCustomer([], registering({ owner: undefined, ...answer }));
        expect(await screen.findByText(/did not save the customer reference. Reload the page/)).toBeDefined();
        expect(screen.queryByText('Share payment link')).toBeNull();
        expect(screen.queryByText('Copy checkout link')).toBeNull();
      });
    });
  });

  it('a payment shows which forwards arrived and which one did not', async () => {
    const { id } = await mintId(
      { network: 'eip155:8453', asset: 'USDC', amount: 30_000_000n },
      { destination: MERCHANT_DEST, snapshot: ACTIVE_SNAPSHOT },
    );
    const forward = (kind: string, amount: string): Record<string, unknown> => ({
      kind,
      tx_hash: `0x${kind}`,
      merchant_amount: amount,
      fee_amount: '0',
    });
    const fetchFn = stubApi({
      [`GET /v2/payments/${id}`]: () => ({
        body: {
          id,
          ref: 'AB12C-DE34F',
          status: 'paid',
          scheme: 'eip155/1',
          network: 'eip155:8453',
          asset: 'eip155:8453/erc20:0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',
          deposit_address: MERCHANT_DEST,
          received: { confirmed: '30000000', pending: '0' },
          transfers: [],
          settlements: [forward('swept', '24875000'), forward('deferred', '5000000')],
        },
      }),
    });
    render(
      <UiProvider strings={createUiStrings('en')}>
        <PaymentDetailScreen
          api={new DashboardApiClient({ baseUrl: 'https://api.zkpay.cc', token: 't', fetchFn })}
          paymentId={id}
          payHost="pay.zkpay.cc"
          destinations={[]}
        />
      </UiProvider>,
    );

    const row = async (amount: string): Promise<string | null | undefined> =>
      (await screen.findByText(amount)).closest('tr')?.textContent;
    expect(await row('24875000')).toMatch(/^Forward0x/);
    expect(await row('5000000')).toMatch(/^Could not be forwarded0x/);
  });

  it.each([
    [[], 'Your new EVM address is saved. Links you create here use it from now on.'],
    [
      [OLD_ADDRESS],
      'Your new EVM address is saved. Links you create here use it from now on. Retire the old one if you no longer use it. While both are active, a payment created through the API has to name one of them.',
    ],
  ])('says what a new address changes, next to %j', async (destinations, message) => {
    const onChanged = vi.fn();
    const fetchFn = stubApi({
      'POST /v2/auth/actions': () => ({ body: { nonce: 'n-1', text: 'zkpay: add a destination' } }),
      'POST /v2/destinations': () => ({ status: 201, body: {} }),
    });
    render(
      <UiProvider strings={createUiStrings('en')}>
        <DestinationsScreen
          api={new DashboardApiClient({ baseUrl: 'https://api.zkpay.cc', token: 't', fetchFn })}
          isOwner
          destinations={destinations}
          historyMode={false}
          onSignAction={() => Promise.resolve('0x01')}
          onChanged={onChanged}
        />
      </UiProvider>,
    );

    fireEvent.change(screen.getByLabelText('New destination address'), { target: { value: MERCHANT_DEST } });
    fireEvent.click(screen.getByRole('button', { name: /Save immediately/ }));

    await screen.findByText(message);
    expect(onChanged).toHaveBeenCalledOnce();
  });

  it.each([
    ['add', null, `eip155:8453:${MERCHANT_DEST}`, 'Your address for EVM was added: 0x3C44...93BC,'],
    [
      'change',
      `eip155:8453:${FOREIGN_DEST}`,
      `eip155:8453:${MERCHANT_DEST}`,
      'Your address for EVM was changed: 0x0000...dEaD -> 0x3C44...93BC,',
    ],
    ['retire', `eip155:8453:${MERCHANT_DEST}`, null, 'Your address for EVM was retired: 0x3C44...93BC,'],
  ])('every page tells the team about a recent %s of an address', async (action, oldAddress, newAddress, notice) => {
    const fetchFn = stubApi({
      'GET /v2/destinations/changes': () => ({
        body: {
          data: [
            {
              id: 'c-1',
              action,
              family: 'eip155',
              old: oldAddress,
              new: newAddress,
              signed_by: OWNER_CAIP10,
              applied_at: new Date().toISOString(),
            },
          ],
          next_cursor: null,
        },
      }),
    });
    render(
      <DashboardApp
        initialPath="/settings/payments"
        initialSession={OWNER_SESSION}
        initialMerchant={OWNER_MERCHANT}
        fetchFn={fetchFn}
      />,
    );

    const banner = await screen.findByText(/Links you already shared still pay the address they were created with/);
    expect(banner.textContent).toContain(notice);
    expect(banner.textContent).toContain('signed by the owner wallet on');
  });

  it('payment settings show and save only the tolerance', async () => {
    let saved: Record<string, unknown> | undefined;
    render(
      <DashboardApp
        initialPath="/settings/payments"
        initialSession={OWNER_SESSION}
        initialMerchant={OWNER_MERCHANT}
        fetchFn={stubApi({
          'GET /v2/merchant/settings': () => ({
            body: { tolerance_bps: 50 },
          }),
          'PATCH /v2/merchant/settings': (init) => {
            saved = parseBody(init);
            return { body: saved };
          },
        })}
      />,
    );
    const field = await screen.findByLabelText(/Underpayment tolerance/);
    expect(screen.getAllByRole('textbox')).toEqual([field]);

    fireEvent.click(screen.getByRole('button', { name: 'Save settings' }));
    await screen.findByText('Payment settings saved.');
    expect(saved).toEqual({ tolerance_bps: 50 });
  });

  it('team screen keeps the no-recovery notice and shows no alert email', () => {
    render(
      <DashboardApp
        initialPath="/settings/team"
        initialSession={OWNER_SESSION}
        initialMerchant={OWNER_MERCHANT}
        fetchFn={stubApi({})}
      />,
    );

    expect(screen.getByText(/There is no recovery wallet and no owner replacement/)).toBeDefined();
    expect(screen.queryByText(/email/i)).toBeNull();
  });

  it('webhooks screen says which endpoints are failing or disabled and how to re-enable them', async () => {
    const endpoint = (status: WebhookEndpointRow['status']): WebhookEndpointRow => ({
      id: `ep-${status}`,
      url: `https://${status}.example/hook`,
      status,
      envelope_version: 2,
      types: null,
      failing_since: null,
      created_at: '2026-12-01T00:00:00Z',
    });
    const fetchFn = stubApi({
      'GET /v2/webhook-endpoints': () => ({
        body: { data: [endpoint('active'), endpoint('failing'), endpoint('disabled')], next_cursor: null },
      }),
    });
    render(
      <DashboardApp
        initialPath="/webhooks"
        initialSession={OWNER_SESSION}
        initialMerchant={OWNER_MERCHANT}
        fetchFn={fetchFn}
      />,
    );

    const notices = await screen.findAllByText(/chooses "Send test ping"/);
    expect(notices.map((notice) => notice.textContent)).toEqual([
      expect.stringMatching(/^https:\/\/failing\.example\/hook is failing/),
      expect.stringMatching(/^https:\/\/disabled\.example\/hook is disabled/),
    ]);
  });
});
