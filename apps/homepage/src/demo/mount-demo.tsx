import { openZkpayCheckout, watchZkpayPayment } from '@zkpay/checkout';
import { registerZkpayElements } from '@zkpay/checkout/elements';
import { createRegistryClient, getSnapshot, isOpen } from '@zkpay/registry';
import { isDetectedInFull, isPaid, parseAssetAmount, type Payment } from '@zkpay/sdk';
import { mintId } from '@zkpay/sdk/mint';
import { Badge } from '@zkpay/ui/components/badge';
import { Button } from '@zkpay/ui/components/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { CheckIcon } from 'lucide-react';
import { createElement, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';

type DemoTab = 'store' | 'channel';

interface NetworkOption {
  readonly slug: string;
  readonly caip2: string;
  readonly label: string;
  readonly family: 'eip155' | 'solana' | 'sui';
  readonly defaultDest: string;
}

const DEFAULT_DEMO_DESTS: Readonly<Record<'eip155' | 'solana' | 'sui', string>> = {
  eip155: '0x70997970C51812dc3A010C7d01b50e0d17dc79C8',
  solana: '7v91N7iZ9mNicL8WfG6cgSCKyRXydQjLh6UYBWwm6y1Q',
  sui: '0x0000000000000000000000000000000000000000000000000000000000000001',
};

function slugOfNetwork(name: string): string {
  return name.toLowerCase().replaceAll(/\s+/g, '-');
}

function buildDemoNetworks(snapshot: ReturnType<typeof getSnapshot>): readonly NetworkOption[] {
  const client = createRegistryClient(snapshot);
  const openIds = new Set(client.listNetworks({ deployment: isOpen }).map(({ caip2 }) => caip2));
  return snapshot.networks
    .filter((net) => net.testnet && openIds.has(net.caip2))
    .filter((net) => snapshot.assets.some((a) => a.network === net.caip2 && a.symbol === 'USDC'))
    .filter(
      (net): net is typeof net & { readonly family: 'eip155' | 'solana' | 'sui' } =>
        net.family === 'eip155' || net.family === 'solana' || net.family === 'sui',
    )
    .map((net) => ({
      slug: slugOfNetwork(net.name),
      caip2: net.caip2,
      label: net.name,
      family: net.family,
      defaultDest: DEFAULT_DEMO_DESTS[net.family],
    }));
}

const STORE_ITEMS = [
  { id: 'coffee', name: 'Espresso beans', price: '5.00' },
  { id: 'hoodie', name: 'Studio hoodie', price: '25.00' },
  { id: 'keyboard', name: 'Compact keyboard', price: '75.00' },
] as const;

const CUSTOMERS = ['alice', 'bob', 'carol'] as const;

function resolveEndpoints(): { readonly apiUrl: string; readonly payOrigin: string; readonly rtUrl: string } {
  const isLocal =
    window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
  const params = isLocal ? new URLSearchParams(window.location.search) : new URLSearchParams();
  return {
    apiUrl: (params.get('api') ?? 'https://api.zkpay.cc').replace(/\/+$/, ''),
    payOrigin: (params.get('pay') ?? 'https://pay.zkpay.cc').replace(/\/+$/, ''),
    rtUrl: (params.get('rt') ?? 'wss://rt.zkpay.cc').replace(/\/+$/, ''),
  };
}

function LiveDemo() {
  const snapshot = useMemo(() => getSnapshot(), []);
  const registry = useMemo(() => createRegistryClient(snapshot), [snapshot]);
  const demoNetworks = useMemo(() => buildDemoNetworks(snapshot), [snapshot]);
  const endpoints = useMemo(() => resolveEndpoints(), []);
  const [tab, setTab] = useState<DemoTab>(() =>
    window.location.hash === '#channel' ? 'channel' : 'store',
  );
  const [networkSlug, setNetworkSlug] = useState<string>(
    () => demoNetworks.find((n) => n.label === 'Base Sepolia')?.slug ?? demoNetworks[0]?.slug ?? '',
  );
  const [selectedItem, setSelectedItem] = useState<string>(STORE_ITEMS[1].id);
  const [fastReturn, setFastReturn] = useState(true);
  const [customDest, setCustomDest] = useState('');
  const [customer, setCustomer] = useState<string>(CUSTOMERS[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [activeId, setActiveId] = useState<string>();
  const [activeDest, setActiveDest] = useState<string>();
  const [activeUrl, setActiveUrl] = useState<string>();
  const [livePayment, setLivePayment] = useState<Payment>();
  const [eventLog, setEventLog] = useState<readonly string[]>([]);
  const stopWatchRef = useRef<(() => void) | undefined>(undefined);

  useEffect(() => {
    registerZkpayElements();
    return () => {
      stopWatchRef.current?.();
    };
  }, []);

  const network = demoNetworks.find((n) => n.slug === networkSlug) ?? demoNetworks[0];
  if (network === undefined) return null;
  const destination = customDest.trim() === '' ? network.defaultDest : customDest.trim();

  const appendEvent = (message: string): void => {
    setEventLog((prev) => [`${new Date().toLocaleTimeString()} ${message}`, ...prev.slice(0, 7)]);
  };

  const watchId = (id: string): void => {
    stopWatchRef.current?.();
    stopWatchRef.current = watchZkpayPayment({
      paymentId: id,
      apiBaseUrl: endpoints.apiUrl,
      realtimeBaseUrl: endpoints.rtUrl,
      onUpdate: (payment) => {
        setLivePayment(payment);
      },
      onSeen: () => {
        appendEvent('payment.seen detected on chain');
      },
      onPaid: () => {
        appendEvent('payment.confirmed finalized');
      },
      onTransfer: (transfer) => {
        appendEvent(`transfer ${transfer.status}: ${transfer.amount}`);
      },
    });
  };

  const startStoreCheckout = async (): Promise<void> => {
    setBusy(true);
    setError(undefined);
    setLivePayment(undefined);
    try {
      const item = STORE_ITEMS.find((i) => i.id === selectedItem) ?? STORE_ITEMS[0];
      const amountUnits = parseAssetAmount(item.price, network.caip2, 'USDC', registry);
      const minted = await mintId(
        { network: network.caip2, asset: 'USDC', amount: BigInt(amountUnits) },
        { destination, snapshot },
      );
      const registerRes = await fetch(`${endpoints.apiUrl}/v2/payments`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          id: minted.id,
          deposit_address: minted.deposit.address,
          kind: 'single',
          return_on: fastReturn ? 'detected' : 'confirmed',
          auto_redirect_seconds: 5,
          redirect_url: `${window.location.origin}/demo`,
          cancel_url: `${window.location.origin}/demo`,
        }),
      });
      if (!registerRes.ok) {
        const body = (await registerRes.json().catch(() => ({}))) as {
          readonly error?: { readonly message?: string };
        };
        throw new Error(body.error?.message ?? `API returned ${String(registerRes.status)}`);
      }
      const checkoutUrl = `${endpoints.payOrigin}/p/${minted.id}`;
      setActiveId(minted.id);
      setActiveDest(destination);
      setActiveUrl(checkoutUrl);
      setEventLog([]);
      appendEvent(`Created ${item.price} USDC on ${network.label}`);
      watchId(minted.id);
      openZkpayCheckout({
        checkoutUrl,
        onSeen: () => {
          appendEvent('Popup event: zkpay:checkout:seen');
        },
        onPaid: () => {
          appendEvent('Popup event: zkpay:checkout:paid');
        },
        onCancel: () => {
          appendEvent('Popup event: zkpay:checkout:cancelled');
        },
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to start checkout');
    } finally {
      setBusy(false);
    }
  };

  const startChannel = async (): Promise<void> => {
    setBusy(true);
    setError(undefined);
    setLivePayment(undefined);
    try {
      const minted = await mintId(
        { network: network.caip2, asset: 'USDC' },
        { destination, snapshot },
      );
      const registerRes = await fetch(`${endpoints.apiUrl}/v2/payments`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          id: minted.id,
          deposit_address: minted.deposit.address,
          kind: 'per_customer',
          reference_id: `customer:${customer}`,
        }),
      });
      if (!registerRes.ok) {
        const body = (await registerRes.json().catch(() => ({}))) as {
          readonly error?: { readonly message?: string };
        };
        throw new Error(body.error?.message ?? `API returned ${String(registerRes.status)}`);
      }
      setActiveId(minted.id);
      setActiveDest(destination);
      setActiveUrl(`${endpoints.payOrigin}/p/${minted.id}`);
      setEventLog([]);
      appendEvent(`Opened deposit channel for ${customer} on ${network.label}`);
      watchId(minted.id);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to open channel');
    } finally {
      setBusy(false);
    }
  };

  const orderState =
    livePayment === undefined
      ? 'Waiting for payment'
      : isPaid(livePayment)
        ? 'Paid (confirmed)'
        : isDetectedInFull(livePayment)
          ? fastReturn
            ? 'Detected (Fast Return unlocked)'
            : 'Seen (confirming)'
          : livePayment.status;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Demo scenarios">
        <Button
          type="button"
          role="tab"
          aria-selected={tab === 'store'}
          variant={tab === 'store' ? 'default' : 'outline'}
          onClick={() => {
            setTab('store');
            setError(undefined);
          }}
        >
          Online store (one-time)
        </Button>
        <Button
          type="button"
          role="tab"
          aria-selected={tab === 'channel'}
          variant={tab === 'channel' ? 'default' : 'outline'}
          onClick={() => {
            setTab('channel');
            setError(undefined);
          }}
        >
          Exchange / app (payment channel)
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Network and recipient</CardTitle>
          <CardDescription>
            Choose a testnet and optionally paste your own testnet wallet address.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            <span>Network</span>
            <select
              value={networkSlug}
              onChange={(event) => {
                setNetworkSlug(event.target.value);
                setCustomDest('');
              }}
              className="h-11 min-h-11 w-full rounded-lg border bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {demoNetworks.map((option) => (
                <option key={option.slug} value={option.slug}>
                  {option.label} (USDC)
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            <span>Your testnet wallet (optional)</span>
            <input
              type="text"
              value={customDest}
              placeholder={network.defaultDest}
              onChange={(event) => {
                setCustomDest(event.target.value);
              }}
              className="h-11 min-h-11 w-full rounded-lg border bg-background px-3 font-mono text-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            />
          </label>
        </CardContent>
      </Card>

      {tab === 'store' ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.2fr_1fr]">
          <Card>
            <CardHeader>
              <CardTitle>Example store checkout</CardTitle>
              <CardDescription>Select a product and launch a real zkpay checkout popup.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {STORE_ITEMS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelectedItem(item.id);
                    }}
                    className={`flex min-h-16 flex-col items-start justify-center rounded-xl border p-3 text-start text-sm transition-colors ${
                      selectedItem === item.id
                        ? 'border-primary bg-accent font-medium'
                        : 'border-border bg-card hover:bg-muted'
                    }`}
                  >
                    <span>{item.name}</span>
                    <span className="text-xs text-muted-foreground tabular-nums">{item.price} USDC</span>
                  </button>
                ))}
              </div>
              <label className="relative flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm select-none hover:bg-muted/50 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring">
                <input
                  type="checkbox"
                  checked={fastReturn}
                  onChange={(event) => {
                    setFastReturn(event.target.checked);
                  }}
                  className="absolute inset-0 size-full cursor-pointer opacity-0"
                />
                <span
                  aria-hidden="true"
                  className={`flex size-5 shrink-0 items-center justify-center rounded-sm border text-xs font-bold ${
                    fastReturn
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-background'
                  }`}
                >
                  {fastReturn ? <CheckIcon className="size-3.5" /> : null}
                </span>
                <span>Enable Fast Return (let buyer return on detection)</span>
              </label>
              <div className="flex flex-wrap gap-2">
                <Button type="button" busy={busy} onClick={() => void startStoreCheckout()}>
                  Pay with zkpay
                </Button>
                {activeUrl === undefined ? null : (
                  <a
                    href={activeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center px-3 text-sm font-medium underline underline-offset-4"
                  >
                    Open checkout link
                  </a>
                )}
              </div>
              {error === undefined ? null : (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Merchant order panel</CardTitle>
              <CardDescription>Live state synced via watchZkpayPayment.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm text-muted-foreground">Order status</span>
                <Badge
                  variant={livePayment !== undefined && isPaid(livePayment) ? 'success' : 'outline'}
                  className="max-w-full whitespace-normal"
                >
                  {orderState}
                </Badge>
              </div>
              {activeId === undefined ? null : (
                <p className="font-mono text-xs break-all text-muted-foreground">{activeId}</p>
              )}
              <ul role="list" className="space-y-1.5 border-t pt-3 font-mono text-xs text-muted-foreground">
                {eventLog.length === 0 ? (
                  <li>No events yet. Click Pay with zkpay to begin.</li>
                ) : (
                  eventLog.map((line, index) => <li key={`${line}-${String(index)}`}>{line}</li>)
                )}
              </ul>
            </CardContent>
          </Card>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          <Card>
            <CardHeader>
              <CardTitle>Open a customer deposit channel</CardTitle>
              <CardDescription>
                Mounts the real zkpay-channel custom element with browser-side destination verification.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex-row flex-wrap items-end gap-3">
              <label className="flex min-w-44 flex-col gap-1.5 text-sm font-medium">
                <span>Customer</span>
                <select
                  value={customer}
                  onChange={(event) => {
                    setCustomer(event.target.value);
                  }}
                  className="h-11 min-h-11 w-full rounded-lg border bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  {CUSTOMERS.map((name) => (
                    <option key={name} value={name}>
                      customer:{name}
                    </option>
                  ))}
                </select>
              </label>
              <Button type="button" busy={busy} onClick={() => void startChannel()}>
                Generate deposit channel
              </Button>
              {error === undefined ? null : (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
            </CardContent>
          </Card>

          {activeId !== undefined && activeDest !== undefined
            ? createElement('zkpay-channel', {
                'payment-id': activeId,
                'expected-destination': activeDest,
                'api-base-url': endpoints.apiUrl,
                'realtime-base-url': endpoints.rtUrl,
                'pay-origin': endpoints.payOrigin,
              })
            : null}
        </div>
      )}
    </div>
  );
}

const mountNode = document.getElementById('live-demo');
if (mountNode !== null) {
  createRoot(mountNode).render(<LiveDemo />);
}
