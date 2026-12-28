import type { Network } from '@zkpay/registry';
import { Button } from '@zkpay/ui/components/button';
import { Card, CardContent } from '@zkpay/ui/components/card';
import { ChoiceField } from '@zkpay/ui/components/choice-field';
import { FieldGroup } from '@zkpay/ui/components/field';
import { SelectField } from '@zkpay/ui/components/select-field';
import { TextField } from '@zkpay/ui/components/text-field';
import { useRef, useState, type ReactElement } from 'react';
import { useAccount } from '../account/account.ts';
import { addressOf, shortAddress } from '../accounts.ts';
import { ErrorNotice } from '../components/ErrorNotice.tsx';
import { useConfig } from '../config.ts';
import type { CheckedDestination } from '../destinations/check-destinations.ts';
import { DestinationAddress } from '../destinations/DestinationAddress.tsx';
import { useAction } from '../hooks/use-action.ts';
import { assetsOn } from '../payments/registry.ts';
import {
  MismatchError,
  mintPayment,
  saveLink,
  type LinkKind,
  type MintedPayment,
  type SharedPayment,
} from './create-link.ts';
import {
  amountIn,
  keyOf,
  MOST_CUSTOMER_LETTERS,
  readDraft,
  type LinkDraft,
} from './link-draft.ts';

const KINDS: readonly { readonly value: LinkKind; readonly label: string; readonly hint: string }[] = [
  {
    value: 'single',
    label: 'One-time',
    hint: 'One payment of the amount you enter. Leave it empty to take any amount, any number of times.',
  },
  {
    value: 'reusable',
    label: 'Reusable',
    hint: 'Always the same address, for tips, donations or a sticker on the counter.',
  },
  {
    value: 'per_customer',
    label: 'Per customer',
    hint: 'One address that stays with a customer, for top-ups and open accounts.',
  },
];

export interface LinkFormProps {
  readonly networks: readonly [Network, ...Network[]];
  readonly wallets: readonly CheckedDestination[];
  readonly onShared: (payment: SharedPayment) => void;
}

export function LinkForm({ networks, wallets, onShared }: LinkFormProps): ReactElement {
  const { client, destinations } = useAccount();
  const { registry } = useConfig();
  const [kind, setKind] = useState<LinkKind>('single');
  const [network, setNetwork] = useState(networks[0]);
  const [symbol, setSymbol] = useState<string>();
  const [destinationId, setDestinationId] = useState<string>();
  const [amount, setAmount] = useState<string>();
  const [customer, setCustomer] = useState('');
  const [mismatch, setMismatch] = useState<string>();
  const lastTry = useRef<{ readonly key: string; readonly minted: MintedPayment }>(null);

  const assets = assetsOn(registry, network.caip2);
  const asset = assets.find((one) => one.symbol === symbol) ?? assets[0];
  const choices = wallets.filter(({ destination }) => destination.family === network.family);
  const wallet = choices.find(({ destination }) => destination.id === destinationId) ?? choices[0];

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
    customer,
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
            <ChoiceField label="Link type" value={kind} onValueChange={setKind} choices={KINDS} />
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
              <TextField
                label={`Amount in ${asset.symbol}`}
                kind="amount"
                suffix={asset.symbol}
                value={amountIn(draft)}
                onValueChange={setAmount}
                hint="The contract pays zkpay a 0.5% fee when it forwards the money, rounded up to the token's smallest unit. The rest goes straight to your address."
              />
            ) : null}
            {kind === 'per_customer' ? (
              <TextField
                label="Your reference for this customer"
                value={customer}
                onValueChange={setCustomer}
                placeholder="cust_12345"
                hint={`At most ${String(MOST_CUSTOMER_LETTERS)} characters. The same reference gives the same link again.`}
              />
            ) : null}
            {choices.length > 1 ? (
              <SelectField
                label="Which of your addresses gets the money"
                value={wallet.destination.id}
                options={choices.map(({ destination: { id, destination } }) => ({
                  value: id,
                  label: shortAddress(addressOf(destination)),
                }))}
                onValueChange={setDestinationId}
              />
            ) : null}
            <DestinationAddress {...wallet} label="The money goes to" />
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button type="submit" busy={create.busy}>
                {create.error === undefined ? 'Create the link' : 'Try again'}
              </Button>
            </div>
            <ErrorNotice message={create.error} />
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}
