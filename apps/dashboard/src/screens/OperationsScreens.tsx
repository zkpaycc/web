import {
  Banner,
  Button,
  CopyButton,
  TextField,
} from '@zkpay/ui';
import { useEffect, useState, type ReactElement } from 'react';
import {
  DashboardApiClient,
  type ApiKeyRow,
  type DestinationChangeRow,
  type DestinationRecord,
  type MerchantEventRow,
  type MerchantProfile,
  type MerchantSettingsRecord,
  type StaffWalletRow,
  type WebhookEndpointRow,
} from '../api-client.ts';
import { familyName } from '../format.ts';
import { buildRecoveryKit, type RecoveryKitBundle } from '../verification.ts';

// ---------------------------------------------------------------------------
// Webhooks Screen (`DASH-07`)
// ---------------------------------------------------------------------------

function EndpointHealthNotice({ endpoint }: { readonly endpoint: WebhookEndpointRow }): ReactElement | null {
  if (endpoint.status !== 'failing' && endpoint.status !== 'disabled') return null;
  const disabled = endpoint.status === 'disabled';
  return (
    <Banner tone={disabled ? 'danger' : 'warning'} icon="alert">
      {endpoint.url}{' '}
      {disabled
        ? 'is disabled after 7 days of failed deliveries and receives no new events.'
        : 'is failing: no delivery has succeeded for at least 24 hours. After 7 days it is disabled.'}{' '}
      To re-enable it, the owner fixes the receiver, then chooses "Send test ping" below. It turns
      active once it answers with a 2xx status; reload this page to check.
    </Banner>
  );
}

function webhookSnippet(merchantId: string): string {
  return `import { createZkpay, isPaid } from '@zkpay/sdk';

const zkpay = createZkpay({
  destinations: { evm: 'YOUR_WALLET' },
});

const { event } = await zkpay.verifyWebhook(rawBody, headers, {
  isMyPayment: (id) => payments.has(id),
  expectedMerchantId: ${JSON.stringify(merchantId)},
});
const { payment } = event.data;
if (event.type === 'payment.confirmed' && payment !== undefined && isPaid(payment)) {
  await shipOnce(payment.id);
}`;
}

export function WebhooksScreen({
  api,
  merchantId,
  isOwner,
  onSignAction,
}: {
  readonly api: DashboardApiClient;
  readonly merchantId: string;
  readonly isOwner: boolean;
  readonly onSignAction: (message: string) => Promise<string>;
}): ReactElement {
  const [endpoints, setEndpoints] = useState<readonly WebhookEndpointRow[]>([]);
  const [events, setEvents] = useState<readonly MerchantEventRow[]>([]);
  const [newUrl, setNewUrl] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = (): void => {
    void api.listWebhookEndpoints().then((r) => {
      setEndpoints(r.data);
    }).catch(() => {});
    void api.listEvents().then((r) => {
      setEvents(r.data);
    }).catch(() => {});
  };

  useEffect(() => {
    reload();
  }, [api]);

  const handleAddEndpoint = async (): Promise<void> => {
    setError(null);
    setStatusMsg(null);
    try {
      const challenge = await api.issueActionChallenge('webhook_endpoint.create', {
        url: newUrl.trim(),
      });
      const signature = await onSignAction(challenge.text);
      await api.createWebhookEndpoint({
        url: newUrl.trim(),
        action_nonce: challenge.nonce,
        action_signature: signature,
      });
      setNewUrl('');
      setStatusMsg('Endpoint registered and verification ping dispatched by relay.');
      reload();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to register webhook endpoint');
    }
  };

  const verifySnippet = webhookSnippet(merchantId);

  return (
    <div className="zk-stack">
      <section className="zk-card zk-stack">
        <h1>Webhooks</h1>
        <p>
          Your account id is <bdi dir="ltr" className="zk-mono">{merchantId}</bdi>. Pass it to
          verifyWebhook as expectedMerchantId before you add an endpoint. Without it your server
          refuses the test ping, and the endpoint is not saved.
        </p>
        <div>
          <CopyButton value={merchantId} label="Copy account id" />
        </div>
        {isOwner ? (
          <div className="zk-inline-form">
            <TextField
              label="HTTPS webhook URL"
              kind="url"
              value={newUrl}
              onChange={setNewUrl}
              placeholder="https://api.example.com/webhooks/zkpay"
            />
            <Button
              variant="primary"
              onClick={() => {
                void handleAddEndpoint();
              }}
            >
              Add endpoint (owner signature)
            </Button>
          </div>
        ) : (
          <p className="zk-field__hint">Staff role: view-only access to webhook endpoints and logs.</p>
        )}
        {statusMsg !== null ? <Banner tone="success" icon="check">{statusMsg}</Banner> : null}
        {error !== null ? <Banner tone="danger" icon="alert">{error}</Banner> : null}
        {endpoints.map((ep) => (
          <EndpointHealthNotice key={ep.id} endpoint={ep} />
        ))}

        <div className="zk-table-wrap">
          <table className="zk-table">
          <thead>
            <tr>
              <th>URL</th>
              <th>Status</th>
              <th>Version</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {endpoints.map((ep) => (
              <tr key={ep.id}>
                <td className="zk-mono">{ep.url}</td>
                <td>{ep.status}</td>
                <td>v{String(ep.envelope_version)}</td>
                <td>
                  {isOwner ? (
                    <Button
                      variant="secondary"
                      onClick={() => {
                        void api.pingWebhookEndpoint(ep.id).then(() => {
                          setStatusMsg(`Test ping queued for ${ep.url}`);
                        });
                      }}
                    >
                      Send test ping
                    </Button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
          </table>
        </div>
      </section>

      <section className="zk-card zk-stack">
        <h2>Verify EIP-712 Webhook Signatures</h2>
        <pre className="zk-mono">{verifySnippet}</pre>
        <div>
          <CopyButton value={verifySnippet} label="Copy verifyWebhook snippet" />
        </div>
      </section>

      <section className="zk-card zk-stack">
        <h2>Recent Events ({String(events.length)})</h2>
        <div className="zk-table-wrap">
          <table className="zk-table">
          <thead>
            <tr>
              <th>Event ID</th>
              <th>Type</th>
              <th>Created</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {events.map((ev) => (
              <tr key={ev.id}>
                <td className="zk-mono">{ev.id}</td>
                <td>{ev.type}</td>
                <td>{ev.created_at}</td>
                <td>
                  {isOwner ? (
                    <Button
                      variant="quiet"
                      onClick={() => {
                        void api.resendEvent(ev.id).then(() => {
                          setStatusMsg(`Resent ${ev.id} with a fresh 72h retry window.`);
                        });
                      }}
                    >
                      Resend
                    </Button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// API Keys Screen (`DASH-08`, `D-175`)
// ---------------------------------------------------------------------------

export function ApiKeysScreen({
  api,
  isOwner,
  testMode,
  onSignAction,
}: {
  readonly api: DashboardApiClient;
  readonly isOwner: boolean;
  readonly testMode: boolean;
  readonly onSignAction: (message: string) => Promise<string>;
}): ReactElement {
  const [keys, setKeys] = useState<readonly ApiKeyRow[]>([]);
  const [name, setName] = useState('Backend server');
  const [createdSecret, setCreatedSecret] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = (): void => {
    void api.listApiKeys().then((r) => {
      setKeys(r.data);
    }).catch(() => {});
  };

  useEffect(() => {
    reload();
  }, [api]);

  const handleCreate = async (): Promise<void> => {
    setError(null);
    setCreatedSecret(null);
    try {
      const keyName = name.trim() || 'Backend server';
      const scopes = ['payments:read', 'payments:write'];
      const challenge = await api.issueActionChallenge('api_key.create', {
        name: keyName,
        scopes,
        test_mode: testMode,
      });
      const signature = await onSignAction(challenge.text);
      const res = await api.createApiKey({
        name: keyName,
        test_mode: testMode,
        scopes,
        action_nonce: challenge.nonce,
        action_signature: signature,
      });
      setCreatedSecret(res.key);
      reload();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create API key');
    }
  };

  return (
    <section className="zk-card zk-stack">
      <h1>API Keys ({testMode ? 'Test Mode: zk_test_' : 'Live Mode: zk_live_'})</h1>
      <Banner tone="info" icon="info">
        One server serves both modes with strict prefix isolation: <code>zk_test_</code> keys only
        access testnet data and <code>zk_live_</code> keys only access mainnet data. Never place
        your operational owner wallet private key on a server.
      </Banner>

      {isOwner ? (
        <div className="zk-inline-form">
          <TextField label="Key name" value={name} onChange={setName} />
          <Button
            variant="primary"
            onClick={() => {
              void handleCreate();
            }}
          >
            Create {testMode ? 'zk_test_' : 'zk_live_'} key
          </Button>
        </div>
      ) : (
        <p className="zk-field__hint">Staff role: prefixes visible; only owner can create or revoke keys.</p>
      )}

      {createdSecret !== null ? (
        <Banner tone="success" icon="check">
          <div className="zk-stack zk-stack--xs">
            <strong>Copy this key now. It will never be shown again:</strong>
            <bdi dir="ltr" className="zk-mono">{createdSecret}</bdi>
            <div>
              <CopyButton value={createdSecret} label="Copy API key" />
            </div>
          </div>
        </Banner>
      ) : null}

      {error !== null ? <Banner tone="danger" icon="alert">{error}</Banner> : null}

      <div className="zk-table-wrap">
        <table className="zk-table">
        <thead>
          <tr>
            <th>Name</th>
            <th>Prefix</th>
            <th>Mode</th>
            <th>Status</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          {keys.map((k) => (
            <tr key={k.id}>
              <td>{k.name}</td>
              <td className="zk-mono">{k.prefix}...</td>
              <td>{k.test_mode ? 'TEST (zk_test_)' : 'LIVE (zk_live_)'}</td>
              <td>{k.revoked_at === null ? 'Active' : 'Revoked'}</td>
              <td>
                {isOwner && k.revoked_at === null ? (
                  <Button
                    variant="danger"
                    onClick={() => {
                      void api.revokeApiKey(k.id).then(reload);
                    }}
                  >
                    Revoke
                  </Button>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
        </table>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Destinations Screen (`DASH-03`, `D-171`)
// ---------------------------------------------------------------------------

export function DestinationsScreen({
  api,
  isOwner,
  destinations,
  historyMode,
  onSignAction,
  onChanged,
}: {
  readonly api: DashboardApiClient;
  readonly isOwner: boolean;
  readonly destinations: readonly DestinationRecord[];
  readonly historyMode: boolean;
  readonly onSignAction: (message: string) => Promise<string>;
  readonly onChanged: () => void;
}): ReactElement {
  const [changes, setChanges] = useState<readonly DestinationChangeRow[]>([]);
  const [family, setFamily] = useState<'eip155' | 'solana' | 'sui'>('eip155');
  const [newAddress, setNewAddress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (historyMode) {
      void api.listDestinationChanges().then((r) => {
        setChanges(r.data);
      }).catch(() => {});
    }
  }, [api, historyMode]);

  if (historyMode) {
    const csv = [
      'id,action,family,old,new,signed_by,applied_at',
      ...changes.map(
        (c) =>
          `${c.id},${c.action},${c.family},${c.old ?? ''},${c.new ?? ''},${c.signed_by},${c.applied_at}`,
      ),
    ].join('\n');

    return (
      <section className="zk-card zk-stack">
        <div className="zk-page-header">
          <h1>Destination Change History</h1>
          <CopyButton value={csv} label="Copy audit CSV" />
        </div>
        <div className="zk-table-wrap">
          <table className="zk-table">
            <thead>
              <tr>
                <th>Action</th>
                <th>Family</th>
                <th>Old</th>
                <th>New</th>
                <th>Signed by</th>
                <th>Applied</th>
              </tr>
            </thead>
            <tbody>
              {changes.map((c) => (
                <tr key={c.id}>
                  <td>{c.action}</td>
                  <td>{familyName(c.family)}</td>
                  <td className="zk-mono">{c.old ?? '-'}</td>
                  <td className="zk-mono">{c.new ?? '-'}</td>
                  <td className="zk-mono">{c.signed_by}</td>
                  <td>{c.applied_at}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    );
  }

  const handleSetDestination = async (): Promise<void> => {
    setError(null);
    setStatusMsg(null);
    try {
      const caipPrefix =
        family === 'eip155'
          ? 'eip155:8453'
          : family === 'solana'
            ? 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp'
            : 'sui:mainnet';
      const destination = `${caipPrefix}:${newAddress.trim()}`;
      const challenge = await api.issueActionChallenge('destination.set', {
        family,
        destination,
        replaces: null,
      });
      const signature = await onSignAction(challenge.text);
      await api.setDestination({
        family,
        destination,
        replaces: null,
        action_nonce: challenge.nonce,
        action_signature: signature,
      });
      setNewAddress('');
      const hasOldAddress = destinations.some((d) => d.family === family && d.status === 'active');
      setStatusMsg(
        `Your new ${familyName(family)} address is saved. Links you create here use it from now on.${
          hasOldAddress
            ? ' Retire the old one if you no longer use it. While both are active, a payment created through the API has to name one of them.'
            : ''
        }`,
      );
      onChanged();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update destination');
    }
  };

  const handleRetire = async (dest: DestinationRecord): Promise<void> => {
    setError(null);
    try {
      const challenge = await api.issueActionChallenge('destination.retire', {
        destination_id: dest.id,
      });
      const signature = await onSignAction(challenge.text);
      await api.retireDestination(dest.id, {
        action_nonce: challenge.nonce,
        action_signature: signature,
      });
      setStatusMsg(
        `Retired ${dest.destination}. Existing links still pay that address on chain, and pay.zkpay.cc will display a retired-address warning.`,
      );
      onChanged();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to retire destination');
    }
  };

  return (
    <section className="zk-card zk-stack">
      <h1>Destinations</h1>
      <p className="zk-field__hint">
        A change needs a fresh signature from the owner wallet and applies immediately. Links you
        already shared always pay the address they were created with.
      </p>

      {isOwner ? (
        <div className="zk-inline-form">
          <div className="zk-field">
            <label className="zk-field__label" htmlFor="dest-family-select">
              Family
            </label>
            <select
              id="dest-family-select"
              aria-label="Destination family"
              className="zk-field__input"
              value={family}
              onChange={(e) => {
                setFamily(e.target.value as 'eip155' | 'solana' | 'sui');
              }}
            >
              <option value="eip155">EVM (eip155)</option>
              <option value="solana">Solana</option>
              <option value="sui">Sui</option>
            </select>
          </div>
          <TextField
            label="New destination address"
            kind="address"
            value={newAddress}
            onChange={setNewAddress}
          />
          <Button
            variant="primary"
            onClick={() => {
              void handleSetDestination();
            }}
          >
            Save immediately (owner signature)
          </Button>
        </div>
      ) : null}

      {statusMsg !== null ? <Banner tone="success" icon="check">{statusMsg}</Banner> : null}
      {error !== null ? <Banner tone="danger" icon="alert">{error}</Banner> : null}

      <div className="zk-table-wrap">
        <table className="zk-table">
        <thead>
          <tr>
            <th>Family</th>
            <th>Address (CAIP-10)</th>
            <th>Status</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          {destinations.map((d) => (
            <tr key={d.id}>
              <td>{familyName(d.family)}</td>
              <td className="zk-mono">{d.destination}</td>
              <td>{d.status}</td>
              <td>
                {isOwner && d.status === 'active' ? (
                  <Button
                    variant="danger"
                    onClick={() => {
                      void handleRetire(d);
                    }}
                  >
                    Retire
                  </Button>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
        </table>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Team, Settings & Recovery Kit (`DASH-08`, `DASH-13`, `D-127`)
// ---------------------------------------------------------------------------

export function TeamAndSettingsScreen({
  api,
  merchant,
  mode,
  testMode,
  onSignAction,
}: {
  readonly api: DashboardApiClient;
  readonly merchant: MerchantProfile;
  readonly mode: 'team' | 'settings_payments' | 'recovery_kit';
  readonly testMode: boolean;
  readonly onSignAction: (message: string) => Promise<string>;
}): ReactElement {
  const isOwner = merchant.role === 'owner';
  const [wallets, setWallets] = useState<readonly StaffWalletRow[]>([]);
  const [inviteAccount, setInviteAccount] = useState('');
  const [settings, setSettings] = useState<MerchantSettingsRecord | null>(null);
  const [kit, setKit] = useState<RecoveryKitBundle | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (mode === 'team') {
      void api.listWallets().then((r) => {
        setWallets(r.data);
      }).catch(() => {});
    } else if (mode === 'settings_payments') {
      void api.getSettings().then(setSettings).catch(() => {});
    }
  }, [api, mode]);

  if (mode === 'recovery_kit') {
    const handleGenerateKit = async (): Promise<void> => {
      setError(null);
      try {
        const res = await api.listPayments(new URLSearchParams({ limit: '500' }), !testMode);
        const built = await buildRecoveryKit(merchant.display_name ?? 'Merchant', res.data);
        setKit(built);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Failed to build Recovery Kit');
      }
    };

    return (
      <section className="zk-card zk-stack">
        <h1>Offline Recovery Kit</h1>
        <p className="zk-field__hint">
          Export every payment ID alongside SHA-256 checksums (`MANIFEST.json`) and offline recovery
          instructions (`recover.md`). Load `ids.jsonl` into any mirror of pay.zkpay.cc or run
          `zkpay-recover` even if zkpay goes offline.
        </p>
        <Button
          variant="primary"
          onClick={() => {
            void handleGenerateKit();
          }}
        >
          Build Recovery Kit in browser
        </Button>
        {error !== null ? <Banner tone="danger" icon="alert">{error}</Banner> : null}
        {kit !== null ? (
          <div className="zk-stack">
            <div className="zk-row">
              <CopyButton value={kit.idsJsonl} label="Copy ids.jsonl" />
              <CopyButton value={kit.recoverMd} label="Copy recover.md" />
              <CopyButton value={kit.manifestJson} label="Copy MANIFEST.json" />
            </div>
            <pre className="zk-mono">{kit.manifestJson}</pre>
          </div>
        ) : null}
      </section>
    );
  }

  if (mode === 'settings_payments') {
    return (
      <section className="zk-card zk-stack">
        <h1>Payment Settings</h1>
        {settings === null ? (
          <p>Loading settings...</p>
        ) : (
          <div className="zk-stack">
            <TextField
              label="Underpayment tolerance (bps, 0 to 1000; 100 = 1%)"
              kind="amount"
              value={String(settings.tolerance_bps)}
              onChange={(v) => {
                setSettings({ tolerance_bps: Number.parseInt(v, 10) || 0 });
              }}
            />
            <Button
              variant="primary"
              onClick={() => {
                void api.patchSettings(settings).then((saved) => {
                  setSettings(saved);
                  setMsg('Payment settings saved.');
                });
              }}
            >
              Save settings
            </Button>
            {msg !== null ? <Banner tone="success" icon="check">{msg}</Banner> : null}
          </div>
        )}
      </section>
    );
  }

  // Team Wallets (`DASH-13`, `D-127`: zero owner recovery path!)
  const handleInviteStaff = async (): Promise<void> => {
    setError(null);
    setMsg(null);
    try {
      const raw = inviteAccount.trim();
      const parts = raw.split(':');
      const fam =
        parts[0] === 'eip155' || parts[0] === 'solana' || parts[0] === 'sui' ? parts[0] : 'eip155';
      const addr = parts.length >= 3 ? parts.slice(2).join(':') : raw;
      const challenge = await api.issueActionChallenge('wallet.link', {
        family: fam,
        address: addr,
        role: 'staff',
      });
      const signature = await onSignAction(challenge.text);
      const res = await api.inviteStaffWallet({
        family: fam,
        address: addr,
        role: 'staff',
        action_nonce: challenge.nonce,
        action_signature: signature,
      });
      setInviteAccount('');
      setMsg(
        `Staff invite ${res.invite.id} created (24h single-use; share ${res.invite.accept_url} so invitee signs on their own device).`,
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to invite staff wallet');
    }
  };

  return (
    <section className="zk-card zk-stack">
      <h1>Team Operational Wallets</h1>
      <Banner tone="info" icon="info">
        There is no recovery wallet and no owner replacement: if the owner wallet is lost, create a
        new merchant account with a new wallet. Existing payment links keep paying the address they
        were created with.
      </Banner>

      {isOwner ? (
        <div className="zk-inline-form">
          <TextField
            label="Invite staff operational wallet (CAIP-10)"
            kind="address"
            value={inviteAccount}
            onChange={setInviteAccount}
            placeholder="eip155:8453:0x..."
          />
          <Button
            variant="primary"
            onClick={() => {
              void handleInviteStaff();
            }}
          >
            Invite staff wallet
          </Button>
        </div>
      ) : null}

      {msg !== null ? <Banner tone="success" icon="check">{msg}</Banner> : null}
      {error !== null ? <Banner tone="danger" icon="alert">{error}</Banner> : null}

      <div className="zk-table-wrap">
        <table className="zk-table">
        <thead>
          <tr>
            <th>Account</th>
            <th>Role</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          {wallets.map((w) => (
            <tr key={w.id}>
              <td className="zk-mono">
                {w.family}:{w.address}
              </td>
              <td>{w.role}</td>
              <td>
                {isOwner && w.role === 'staff' ? (
                  <Button
                    variant="danger"
                    onClick={() => {
                      void (async () => {
                        const ch = await api.issueActionChallenge('wallet.remove', {
                          wallet_id: w.id,
                        });
                        const sig = await onSignAction(ch.text);
                        await api.removeStaffWallet(w.id, ch.nonce, sig);
                        setWallets((prev) => prev.filter((x) => x.id !== w.id));
                      })();
                    }}
                  >
                    Remove
                  </Button>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
        </table>
      </div>
    </section>
  );
}
