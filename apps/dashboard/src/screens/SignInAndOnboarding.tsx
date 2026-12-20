import {
  Banner,
  Button,
  CopyButton,
  Link,
  TextField,
} from '@zkpay/ui';
import {
  buildCaip122Message,
  buildEvmSiweMessage,
  connectEvmWallet,
  discoverEip6963Wallets,
  discoverSolanaWallets,
  discoverSuiWallets,
  signEvmPersonalMessage,
  signSolanaCaip122,
} from '@zkpay/wallets';
import { useState, type ReactElement } from 'react';
import {
  DashboardApiClient,
  DashboardApiError,
  type DashboardSession,
  type MerchantProfile,
} from '../api-client.ts';
import { dashboardHref } from '../router.ts';
import { DASH_ADAPTERS } from '../verification.ts';

export interface SignInScreenProps {
  readonly api: DashboardApiClient;
  readonly onSignedIn: (session: DashboardSession, merchant: MerchantProfile | null) => void;
}

/**
 * Multi-family CAIP-122 Sign-In (`DASH-01`, `DASH-13`, `D-123`, `D-175`):
 * EVM (SIWE), Solana, and Sui operational wallets with explicit operational-vs-payout separation.
 */
export function SignInScreen({ api, onSignedIn }: SignInScreenProps): ReactElement {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingSession, setPendingSession] = useState<DashboardSession | null>(null);
  const [merchantName, setMerchantName] = useState('');
  const [alertEmail, setAlertEmail] = useState('');

  const finishAuth = async (session: DashboardSession): Promise<void> => {
    api.setToken(session.token);
    try {
      const profile = await api.getMerchantMe();
      onSignedIn(session, profile);
    } catch (err: unknown) {
      if (err instanceof DashboardApiError && err.status === 404) {
        setPendingSession(session);
        return;
      }
      throw err;
    }
  };

  const handleEvmSignIn = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      const wallets = discoverEip6963Wallets();
      const first = wallets[0];
      if (first === undefined) {
        throw new Error('No EVM wallet detected. Install MetaMask, Rabby, or Coinbase Wallet.');
      }
      const { address, chainId } = await connectEvmWallet(first.provider);
      const { nonce } = await api.getNonce();
      const message = buildEvmSiweMessage({
        domain: window.location.host || 'app.zkpay.cc',
        address,
        uri: window.location.origin || 'https://app.zkpay.cc',
        chainId,
        nonce,
        statement: 'Sign in to zkpay merchant dashboard (operational access only).',
      });
      const signature = await signEvmPersonalMessage(first.provider, address, message);
      const res = await api.createSession({ family: 'eip155', message, signature });
      await finishAuth({ token: res.token, account: res.account, family: 'eip155' });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Sign-in failed, try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleSolanaSignIn = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      const wallets = discoverSolanaWallets();
      const first = wallets[0];
      if (first === undefined) {
        throw new Error('No Solana wallet detected (Phantom or Solflare).');
      }
      const { publicKey } = await first.connect();
      const address = publicKey.toBase58();
      const { nonce } = await api.getNonce();
      const message = buildCaip122Message({
        domain: window.location.host || 'app.zkpay.cc',
        address,
        uri: window.location.origin || 'https://app.zkpay.cc',
        chainId: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp',
        nonce,
      });
      const { signatureBase58 } = await signSolanaCaip122(first, message);
      const res = await api.createSession({
        family: 'solana',
        account: address,
        message,
        signature: signatureBase58,
      });
      await finishAuth({ token: res.token, account: res.account, family: 'solana' });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Sign-in failed, try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleSuiSignIn = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      const wallets = discoverSuiWallets();
      const first = wallets[0];
      if (first === undefined) {
        throw new Error('No Sui wallet detected (Slush / Sui Wallet).');
      }
      const accounts = await first.connect();
      const addr = accounts[0]?.address;
      if (addr === undefined) throw new Error('Sui wallet returned no account');
      const { nonce } = await api.getNonce();
      const message = buildCaip122Message({
        domain: window.location.host || 'app.zkpay.cc',
        address: addr,
        uri: window.location.origin || 'https://app.zkpay.cc',
        chainId: 'sui:mainnet',
        nonce,
      });
      const { signature } = await first.signPersonalMessage({
        message: new TextEncoder().encode(message),
        address: addr,
      });
      const res = await api.createSession({
        family: 'sui',
        account: addr,
        message,
        signature,
      });
      await finishAuth({ token: res.token, account: res.account, family: 'sui' });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Sign-in failed, try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateAccount = async (): Promise<void> => {
    if (pendingSession === null) return;
    setBusy(true);
    setError(null);
    try {
      const profile = await api.createMerchant({
        name: merchantName.trim() || 'My Store',
        ...(alertEmail.trim().length > 0 ? { alert_email: alertEmail.trim() } : {}),
      });
      onSignedIn(pendingSession, profile);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not create merchant account');
    } finally {
      setBusy(false);
    }
  };

  if (pendingSession !== null) {
    return (
      <section className="zk-card zk-stack">
        <h1>Create merchant account</h1>
        <Banner tone="info" icon="info">
          This wallet (<bdi dir="ltr" className="zk-mono">{pendingSession.account}</bdi>) is your{' '}
          <strong>operational wallet</strong> for signing in and managing settings only. Your payout
          destination address can — and should — be a separate cold wallet or multisig that receives
          funds.
        </Banner>
        <TextField
          label="Business or display name"
          value={merchantName}
          onChange={setMerchantName}
          placeholder="Acme Goods"
        />
        <TextField
          label="Alert email (optional)"
          kind="email"
          value={alertEmail}
          onChange={setAlertEmail}
          placeholder="security@acme.example"
          hint="We email this address when your payout address changes. It can never be used to change anything or to recover the account."
        />
        <Button
          variant="primary"
          busy={busy}
          onClick={() => {
            void handleCreateAccount();
          }}
        >
          Create merchant account
        </Button>
        {error !== null ? <Banner tone="danger" icon="alert">{error}</Banner> : null}
      </section>
    );
  }

  return (
    <section className="zk-card zk-stack">
      <h1>Sign in to zkpay Dashboard</h1>
      <Banner tone="info" icon="info">
        This wallet is your <strong>operational wallet</strong> for signing in and managing settings
        only. Your payout destination address can — and should — be a separate cold wallet or
        multisig that receives funds.
      </Banner>

      <div className="zk-row">
        <Button
          variant="primary"
          busy={busy}
          onClick={() => {
            void handleEvmSignIn();
          }}
        >
          Sign in with EVM wallet (SIWE)
        </Button>
        <Button
          variant="secondary"
          busy={busy}
          onClick={() => {
            void handleSolanaSignIn();
          }}
        >
          Sign in with Solana wallet
        </Button>
        <Button
          variant="secondary"
          busy={busy}
          onClick={() => {
            void handleSuiSignIn();
          }}
        >
          Sign in with Sui wallet
        </Button>
      </div>

      <p className="zk-field__hint">
        Note for Solana Ledger users: hardware Ledger signing of off-chain Solana messages may not
        be supported by all browser extensions; use a dedicated hot operational wallet for dashboard
        sign-in and keep your cold wallet as your payout destination.
      </p>

      {error !== null ? <Banner tone="danger" icon="alert">{error}</Banner> : null}
    </section>
  );
}

export interface OnboardingScreenProps {
  readonly api: DashboardApiClient;
  readonly session: DashboardSession;
  readonly payHost: string;
  readonly onSignAction: (message: string) => Promise<string>;
  readonly onNavigate: (path: string) => void;
}

/**
 * Streamlined 2-Step Onboarding (`DASH-02`, `D-172`, `D-175`):
 * Step 1: EVM / Solana / Sui payout destination setup + optional starter Test+Live API keys in
 *         ONE batched owner action signature (`onboarding.setup`).
 * Step 2: Instant Test Mode sandbox with 1-click "Pay yourself on testnet" & optional `.env` snippet.
 */
export function OnboardingScreen({
  api,
  session,
  payHost,
  onSignAction,
  onNavigate,
}: OnboardingScreenProps): ReactElement {
  const walletAddrOnly = session.account.split(':').slice(2).join(':') || session.account;
  const [step, setStep] = useState<1 | 2>(1);
  const [evmDest, setEvmDest] = useState(session.family === 'eip155' ? walletAddrOnly : '');
  const [solDest, setSolDest] = useState(session.family === 'solana' ? walletAddrOnly : '');
  const [suiDest, setSuiDest] = useState(session.family === 'sui' ? walletAddrOnly : '');
  const [generateStarterKeys, setGenerateStarterKeys] = useState(true);
  const [starterKeys, setStarterKeys] = useState<{ readonly test_key: string; readonly live_key: string } | null>(null);
  const [actionPreview, setActionPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleStep1Submit = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      const destinations: Array<{ readonly family: string; readonly caip10: string; readonly network: string; readonly rawAddr: string }> = [];
      if (evmDest.trim().length > 0) {
        DASH_ADAPTERS.getByFamily('eip155')?.parseAddress(evmDest.trim());
        destinations.push({
          family: 'eip155',
          network: 'eip155:8453',
          rawAddr: evmDest.trim(),
          caip10: `eip155:8453:${evmDest.trim()}`,
        });
      }
      if (solDest.trim().length > 0) {
        DASH_ADAPTERS.getByFamily('solana')?.parseAddress(solDest.trim());
        destinations.push({
          family: 'solana',
          network: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp',
          rawAddr: solDest.trim(),
          caip10: `solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp:${solDest.trim()}`,
        });
      }
      if (suiDest.trim().length > 0) {
        DASH_ADAPTERS.getByFamily('sui')?.parseAddress(suiDest.trim());
        destinations.push({
          family: 'sui',
          network: 'sui:mainnet',
          rawAddr: suiDest.trim(),
          caip10: `sui:mainnet:${suiDest.trim()}`,
        });
      }
      if (destinations.length === 0) {
        throw new Error('Enter at least one payout destination address (EVM, Solana, or Sui).');
      }

      // Server destination validation (`D-111`: refuses contracts/PDAs/objects that reject native coin)
      for (const d of destinations) {
        const val = await api.validateDestination({
          family: d.family,
          network: d.network,
          destination: d.rawAddr,
        });
        if (!val.ok) {
          throw new Error(
            val.code === 'destination_rejects_native'
              ? `Address on ${d.family} cannot receive native coins (${val.code}). Paste a wallet address instead.`
              : `Destination refused on ${d.family}: ${val.code ?? 'invalid'}`,
          );
        }
      }

      const payloadDests = destinations.map((d) => ({ family: d.family, caip10: d.caip10 }));
      const challenge = await api.issueActionChallenge('onboarding.setup', {
        destinations: payloadDests,
        generate_starter_keys: generateStarterKeys,
      });
      setActionPreview(challenge.message);
      const signature = await onSignAction(challenge.message);

      const res = await api.completeOnboarding({
        destinations: payloadDests,
        generate_starter_keys: generateStarterKeys,
        action_id: challenge.action_id,
        signature,
      });
      if (res.starter_keys !== undefined) {
        setStarterKeys(res.starter_keys);
      }
      setStep(2);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Onboarding failed');
    } finally {
      setBusy(false);
    }
  };

  if (step === 2) {
    const envSnippet =
      starterKeys !== null
        ? [
            '# Keep in your backend .env — NEVER place your operational owner wallet private key on a server (D-175)',
            `ZKPAY_API_KEY=${starterKeys.test_key}`,
            `# Switch to live mode when ready:`,
            `# ZKPAY_API_KEY=${starterKeys.live_key}`,
          ].join('\n')
        : null;

    return (
      <section className="zk-card zk-stack">
        <h1>Step 2 of 2: Test Mode Sandbox</h1>
        <Banner tone="success" icon="check">
          Your payout destinations are pinned and active immediately.
        </Banner>

        {envSnippet !== null ? (
          <div className="zk-card zk-stack">
            <strong>Starter API keys (shown once)</strong>
            <pre className="zk-mono">{envSnippet}</pre>
            <CopyButton value={envSnippet} label="Copy .env quickstart" />
          </div>
        ) : null}

        <div className="zk-row">
          <Button
            variant="primary"
            onClick={() => {
              onNavigate(dashboardHref('/links/new', true));
            }}
          >
            Pay yourself on testnet
          </Button>
          <Link href={`https://${payHost}/x`} external>
            Open Explorer Forward tool
          </Link>
          <Button
            variant="secondary"
            onClick={() => {
              onNavigate(dashboardHref('/', false));
            }}
          >
            Go straight to Live Home
          </Button>
        </div>
      </section>
    );
  }

  return (
    <section className="zk-card zk-stack">
      <h1>Step 1 of 2: Set your payout destinations</h1>
      <Banner tone="warning" icon="alert" surface="trust">
        Your connected wallet is for <strong>dashboard operations only</strong>. For production
        revenue, we recommend replacing the prefilled address with a separate payout wallet (such as
        a cold wallet or multisig) that never connects to the dashboard.
      </Banner>

      <TextField
        label="EVM payout destination (Base, Ethereum, Arbitrum, Polygon...)"
        kind="address"
        value={evmDest}
        onChange={setEvmDest}
        placeholder="0x..."
        hint="Changing this later only affects new payment links. Links you already shared always pay the address they were created with."
      />
      <TextField
        label="Solana payout destination (optional)"
        kind="address"
        value={solDest}
        onChange={setSolDest}
        placeholder="Solana wallet address..."
        hint="Changing this later only affects new payment links."
      />
      <TextField
        label="Sui payout destination (optional)"
        kind="address"
        value={suiDest}
        onChange={setSuiDest}
        placeholder="0x... (64-hex Sui address)"
        hint="Changing this later only affects new payment links."
      />

      <p className="zk-field__hint">
        Using an exchange deposit address?{' '}
        <Link href="https://zkpay.cc/docs/destinations" external>
          Read the destination compatibility guide
        </Link>
        .
      </p>

      <label className="zk-row">
        <input
          type="checkbox"
          checked={generateStarterKeys}
          onChange={(e) => {
            setGenerateStarterKeys(e.target.checked);
          }}
        />
        <span>Also generate starter API keys (Test + Live) in this same owner signature</span>
      </label>

      {actionPreview !== null ? (
        <div className="zk-card" data-surface="trust">
          <strong>Action text to sign in your wallet</strong>
          <pre className="zk-mono">{actionPreview}</pre>
        </div>
      ) : null}

      <Button
        variant="primary"
        busy={busy}
        onClick={() => {
          void handleStep1Submit();
        }}
      >
        Confirm destinations (1 signature)
      </Button>

      {error !== null ? <Banner tone="danger" icon="alert">{error}</Banner> : null}
    </section>
  );
}
