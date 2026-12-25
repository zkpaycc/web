import type { Network } from '@zkpay/registry';
import { Button, RadioGroup, SelectField, TextField } from '@zkpay/ui';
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

const KINDS: readonly { readonly value: LinkKind; readonly label: string; readonly description: string }[] =
  [
    {
      value: 'single',
      label: 'One-time',
      description:
        'One payment of the amount you enter. Leave it empty to take any amount, any number of times',
    },
    {
      value: 'reusable',
      label: 'Reusable',
      description: 'Always the same address, for tips, donations or a sticker on the counter',
    },
    {
      value: 'per_customer',
      label: 'Per customer',
      description: 'One address that stays with a customer, for top-ups and open accounts',
    },
  ];

export interface LinkFormProps {
  /** Open networks where the owner has an address. */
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
    <form
      className="zk-stack"
      onSubmit={(event) => {
        event.preventDefault();
        create.run(draft);
      }}
    >
      <RadioGroup name="link-kind" legend="Link type" value={kind} onChange={setKind} options={KINDS} />
      <div className="zk-grid-2">
        <SelectField
          label="Network"
          value={network.caip2}
          options={networks.map(({ caip2, name }) => ({ value: caip2, label: name }))}
          onChange={(caip2) => {
            setNetwork(networks.find((one) => one.caip2 === caip2) ?? networks[0]);
          }}
        />
        <SelectField
          label="Token"
          value={asset.symbol}
          options={assets.map((one) => ({ value: one.symbol, label: one.symbol }))}
          onChange={setSymbol}
        />
      </div>
      {kind === 'single' ? (
        <TextField
          label={`Amount in ${asset.symbol}`}
          kind="amount"
          value={amountIn(draft)}
          onChange={setAmount}
          hint="The contract pays zkpay a 0.5% fee when it forwards the money, rounded up to the token's smallest unit. The rest goes straight to your address."
        />
      ) : null}
      {kind === 'per_customer' ? (
        <TextField
          label="Your reference for this customer"
          value={customer}
          onChange={setCustomer}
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
          onChange={setDestinationId}
        />
      ) : null}
      <DestinationAddress {...wallet} label="The money goes to" />
      <div>
        <Button variant="primary" type="submit" busy={create.busy}>
          {create.error === undefined ? 'Create the link' : 'Try again'}
        </Button>
      </div>
      <ErrorNotice message={create.error} />
    </form>
  );
}
