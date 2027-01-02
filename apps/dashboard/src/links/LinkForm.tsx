import type { Network } from '@zkpay/registry';
import { Button } from '@zkpay/ui/components/button';
import { Card, CardContent } from '@zkpay/ui/components/card';
import { ChoiceField } from '@zkpay/ui/components/choice-field';
import { Disclosure } from '@zkpay/ui/components/disclosure';
import { FieldGroup } from '@zkpay/ui/components/field';
import { SelectField } from '@zkpay/ui/components/select-field';
import { TextField } from '@zkpay/ui/components/text-field';
import { useRef, useState, type ReactElement } from 'react';
import { useAccount } from '../account/account.ts';
import { addressOf } from '../accounts.ts';
import { ErrorNotice } from '../components/ErrorNotice.tsx';
import { useConfig } from '../config.ts';
import type { CheckedDestination } from '../destinations/check-destinations.ts';
import { DestinationAddress } from '../destinations/DestinationAddress.tsx';
import { useAction } from '../hooks/use-action.ts';
import { useLoad } from '../hooks/use-load.ts';
import { assetsOn } from '../payments/registry.ts';
import {
  MismatchError,
  mintPayment,
  saveLink,
  type LinkKind,
  type MintedPayment,
  type ReturnOnOption,
  type SharedPayment,
} from './create-link.ts';
import {
  amountIn,
  keyOf,
  MOST_CUSTOMER_LETTERS,
  MOST_REFERENCE_LETTERS,
  readDraft,
  type LinkDraft,
} from './link-draft.ts';

const KINDS: readonly { readonly value: LinkKind; readonly label: string; readonly hint: string }[] = [
  {
    value: 'single',
    label: 'One-time payment',
    hint: 'Fixed amount for one order or invoice.',
  },
  {
    value: 'per_customer',
    label: 'Payment channel',
    hint: 'One address for one customer, for any amount, again and again.',
  },
];

const EXPIRY_PRESETS: readonly { readonly value: string; readonly label: string }[] = [
  { value: '0', label: 'No expiry' },
  { value: '15', label: '15 minutes' },
  { value: '60', label: '1 hour' },
  { value: '1440', label: '24 hours' },
];

const RETURN_ON_OPTIONS: readonly { readonly value: ReturnOnOption | 'default'; readonly label: string }[] = [
  { value: 'default', label: 'Use account default' },
  { value: 'detected', label: 'As soon as it is seen (Fast Return)' },
  { value: 'confirmed', label: 'After confirmation' },
];

export interface LinkFormProps {
  readonly networks: readonly [Network, ...Network[]];
  readonly wallets: readonly CheckedDestination[];
  readonly onShared: (payment: SharedPayment) => void;
}

export function LinkForm({ networks, wallets, onShared }: LinkFormProps): ReactElement {
  const { client, destinations } = useAccount();
  const { registry } = useConfig();
  const defaults = useLoad('merchant-settings', (signal) => client.get('/v2/merchants/me/settings', { signal }));
  const [kind, setKind] = useState<LinkKind>('single');
  const [network, setNetwork] = useState(networks[0]);
  const [symbol, setSymbol] = useState<string>();
  const [amount, setAmount] = useState<string>();
  const [reference, setReference] = useState('');
  const [customer, setCustomer] = useState('');
  const [redirectUrl, setRedirectUrl] = useState('');
  const [cancelUrl, setCancelUrl] = useState('');
  const [expiryMinutes, setExpiryMinutes] = useState('0');
  const [returnOn, setReturnOn] = useState<ReturnOnOption | 'default'>('default');
  const [mismatch, setMismatch] = useState<string>();
  const lastTry = useRef<{ readonly key: string; readonly minted: MintedPayment }>(null);

  const assets = assetsOn(registry, network.caip2);
  const asset = assets.find((one) => one.symbol === symbol) ?? assets[0];
  const wallet = wallets.find(({ destination }) => destination.network === network.caip2);
  const merchantDefaults = defaults.state.status === 'ready' ? defaults.state.data : undefined;

  const create = useAction(async (draft: LinkDraft) => {
    const request = readDraft(draft);
    const key = keyOf(request);
    const minted =
      lastTry.current?.key === key ? lastTry.current.minted : await mintPayment(request, registry);
    lastTry.current = { key, minted };
    try {
      onShared(await saveLink({ client, destinations, registry }, request, minted));
    } catch (error) {
      if (!(error instanceof MismatchError)) throw error;
      setMismatch(error.message);
    }
  });

  if (mismatch !== undefined) return <ErrorNotice message={mismatch} />;
  if (asset === undefined || wallet === undefined) {
    return <ErrorNotice message={`This page knows no token on ${network.name}.`} />;
  }

  const draft: LinkDraft = {
    kind,
    network,
    asset,
    destination: addressOf(wallet.destination.destination),
    reference,
    customer,
    redirectUrl,
    cancelUrl,
    quoteExpiryMinutes: Number(expiryMinutes),
    returnOn,
    ...(amount === undefined ? {} : { amount }),
  };

  return (
    <Card className="max-w-2xl">
      <CardContent>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            create.run(draft);
          }}
        >
          <FieldGroup>
            <ChoiceField label="Payment type" value={kind} onValueChange={setKind} choices={KINDS} />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <SelectField
                label="Network"
                value={network.caip2}
                options={networks.map(({ caip2, name }) => ({ value: caip2, label: name }))}
                onValueChange={(caip2) => {
                  setNetwork(networks.find((one) => one.caip2 === caip2) ?? networks[0]);
                }}
              />
              <SelectField
                label="Token"
                value={asset.symbol}
                options={assets.map((one) => ({ value: one.symbol, label: one.symbol }))}
                onValueChange={setSymbol}
              />
            </div>
            {kind === 'single' ? (
              <>
                <TextField
                  label={`Amount in ${asset.symbol}`}
                  kind="amount"
                  suffix={asset.symbol}
                  value={amountIn(draft)}
                  onValueChange={setAmount}
                />
                <TextField
                  label="Order or invoice reference (optional)"
                  value={reference}
                  onValueChange={setReference}
                  placeholder="order_12345"
                  hint={`At most ${String(MOST_REFERENCE_LETTERS)} characters. Visible only to your team.`}
                />
              </>
            ) : (
              <TextField
                label="Customer reference (optional)"
                value={customer}
                onValueChange={setCustomer}
                placeholder="cust_12345"
                hint={`At most ${String(MOST_CUSTOMER_LETTERS)} characters. The same reference gives you the same payment channel.`}
              />
            )}

            <Disclosure title="Checkout options (optional)">
              <FieldGroup className="pt-2">
                <TextField
                  label="Return URL"
                  kind="url"
                  value={redirectUrl}
                  onValueChange={setRedirectUrl}
                  placeholder={merchantDefaults?.default_redirect_url ?? 'https://shop.example/thanks'}
                />
                <TextField
                  label="Cancel URL"
                  kind="url"
                  value={cancelUrl}
                  onValueChange={setCancelUrl}
                  placeholder={merchantDefaults?.default_cancel_url ?? 'https://shop.example/cart'}
                />
                {kind === 'single' ? (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <SelectField
                      label="Price hold"
                      value={expiryMinutes}
                      options={EXPIRY_PRESETS}
                      onValueChange={setExpiryMinutes}
                    />
                    <SelectField
                      label="Fast Return"
                      value={returnOn}
                      options={RETURN_ON_OPTIONS}
                      onValueChange={(value) => {
                        setReturnOn(value);
                      }}
                    />
                  </div>
                ) : null}
              </FieldGroup>
            </Disclosure>

            <DestinationAddress {...wallet} label="The money goes to" copyable={false} />
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button type="submit" busy={create.busy}>
                {create.error === undefined
                  ? kind === 'per_customer'
                    ? 'Create payment channel'
                    : 'Create payment'
                  : 'Try again'}
              </Button>
            </div>
            <ErrorNotice message={create.error} />
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}
