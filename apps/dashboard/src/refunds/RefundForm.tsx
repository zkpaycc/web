import type { Snapshot } from '@zkpay/registry';
import {
  AddressBlock,
  Banner,
  Button,
  Checkbox,
  CopyButton,
  SelectField,
  TextField,
} from '@zkpay/ui';
import { useState, type ReactElement } from 'react';
import { ErrorNotice } from '../components/ErrorNotice.tsx';
import { Amount, Code } from '../components/values.tsx';
import { useConfig } from '../config.ts';
import { messageOf } from '../error-message.ts';
import { walletExamples } from '../families.ts';
import { describeAmount } from '../payments/amounts.ts';
import { networkName } from '../payments/registry.ts';
import { findWallets, type Wallet } from '../wallets.ts';
import { draftFor, readDraft } from './refund-draft.ts';
import type { Refund } from './refund-record.ts';
import type { RefundableTransfer } from './refundable.ts';

export interface RefundFormProps {
  readonly paymentRef: string;
  readonly transfers: readonly [RefundableTransfer, ...RefundableTransfer[]];
  readonly busy: boolean;
  /** Why the last try ended without a refund. */
  readonly error: string | undefined;
  readonly onSend: (wallet: Wallet, refund: Refund) => void;
}

/** Fills the refund in from the transfer that is paid back, and shows it once more before a wallet opens. */
export function RefundForm({
  paymentRef,
  transfers,
  busy,
  error,
  onSend,
}: RefundFormProps): ReactElement {
  const { registry } = useConfig();
  const [transfer, setTransfer] = useState(transfers[0]);
  const [draft, setDraft] = useState(() => draftFor(transfer, registry));
  const [refund, setRefund] = useState<Refund>();
  const [mistake, setMistake] = useState<string>();

  const choose = (index: string): void => {
    const chosen = transfers[Number(index)] ?? transfers[0];
    setTransfer(chosen);
    setDraft(draftFor(chosen, registry));
  };

  const review = (): void => {
    try {
      setRefund(readDraft(draft, transfer, registry));
      setMistake(undefined);
    } catch (reason) {
      setMistake(messageOf(reason));
    }
  };

  if (refund !== undefined) {
    return (
      <RefundReview
        refund={refund}
        busy={busy}
        error={error}
        onSend={onSend}
        onBack={() => {
          setRefund(undefined);
        }}
      />
    );
  }

  return (
    <>
      {transfers.length > 1 ? (
        <SelectField
          label="Transfer to pay back"
          value={String(transfers.indexOf(transfer))}
          options={transfers.map(({ network, asset, limit }, index) => ({
            value: String(index),
            label: `${describeAmount(registry, asset, limit)} on ${networkName(registry, network)}`,
          }))}
          onChange={choose}
        />
      ) : null}
      <ArrivedTransfer transfer={transfer} />
      <Banner tone="warning" icon="alert">
        If this payment came from an exchange, the address above belongs to the exchange, not your
        customer. Ask the customer for a refund address.
      </Banner>
      <div>
        <CopyButton
          value={addressQuestion(registry, paymentRef, transfer)}
          label="Copy a message that asks for an address"
        />
      </div>
      <TextField
        label="Send the refund to"
        kind="address"
        value={draft.to}
        onChange={(to) => {
          setDraft({ ...draft, to, isAddressChecked: false });
        }}
      />
      <TextField
        label="Amount"
        kind="amount"
        value={draft.amount}
        hint={`At most ${describeAmount(registry, transfer.asset, transfer.limit)}`}
        onChange={(amount) => {
          setDraft({ ...draft, amount });
        }}
      />
      <Checkbox
        checked={draft.isAddressChecked}
        onChange={(isAddressChecked) => {
          setDraft({ ...draft, isAddressChecked });
        }}
      >
        I checked this address with the customer
      </Checkbox>
      <ErrorNotice message={mistake} />
      <div>
        <Button variant="primary" disabled={!draft.isAddressChecked} onClick={review}>
          Review the refund
        </Button>
      </div>
    </>
  );
}

function ArrivedTransfer({ transfer }: { readonly transfer: RefundableTransfer }): ReactElement {
  const { registry } = useConfig();
  const { asset, limit, network, from } = transfer;
  return (
    <p>
      <Amount asset={asset} amount={String(limit)} /> arrived on {networkName(registry, network)}
      {from === undefined ? null : (
        <>
          {' '}
          from <Code>{from}</Code>
        </>
      )}
    </p>
  );
}

function addressQuestion(
  registry: Snapshot,
  paymentRef: string,
  { asset, suggested, network }: RefundableTransfer,
): string {
  const amount = describeAmount(registry, asset, suggested);
  const place = networkName(registry, network);
  return `Hello, I want to pay back ${amount} for payment ${paymentRef}. Please send me an address of yours on ${place} that can receive it.`;
}

interface RefundReviewProps extends Pick<RefundFormProps, 'busy' | 'error' | 'onSend'> {
  readonly refund: Refund;
  readonly onBack: () => void;
}

function RefundReview({ refund, busy, error, onSend, onBack }: RefundReviewProps): ReactElement {
  const { registry } = useConfig();
  const [wallets] = useState(() => findWallets('eip155'));
  const place = networkName(registry, refund.network);
  return (
    <>
      <h3>Your wallet will send</h3>
      <p>
        <strong>
          <Amount asset={refund.asset} amount={refund.amount} />
        </strong>{' '}
        on {place}
      </p>
      <AddressBlock
        label="To this address"
        address={refund.to}
        networkName={place}
        caseSensitive={false}
        variant="checked"
        showCopyButton={false}
      />
      <ErrorNotice message={error} />
      {wallets.length === 0 ? (
        <p>
          No EVM wallet found. Install {walletExamples('eip155')}, or send the refund from another
          wallet and enter its transaction hash below.
        </p>
      ) : null}
      <div className="zk-row">
        {wallets.map((wallet) => (
          <Button
            key={wallet.key}
            variant="primary"
            busy={busy}
            onClick={() => {
              onSend(wallet, refund);
            }}
          >
            Send with {wallet.name}
          </Button>
        ))}
        <Button variant="quiet" disabled={busy} onClick={onBack}>
          Change it
        </Button>
      </div>
    </>
  );
}
