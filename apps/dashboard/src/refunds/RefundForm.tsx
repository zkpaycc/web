import type { Snapshot } from '@zkpay/registry';
import { Alert, AlertDescription } from '@zkpay/ui/components/alert';
import { Button } from '@zkpay/ui/components/button';
import { CheckboxField } from '@zkpay/ui/components/checkbox-field';
import { CopyButton } from '@zkpay/ui/components/copy-button';
import { FieldGroup } from '@zkpay/ui/components/field';
import { SelectField } from '@zkpay/ui/components/select-field';
import { TextField } from '@zkpay/ui/components/text-field';
import { AddressBlock } from '@zkpay/ui/payment/address-block';
import { AlertTriangleIcon } from 'lucide-react';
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
  readonly error: string | undefined;
  readonly onSend: (wallet: Wallet, refund: Refund) => void;
}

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
    <FieldGroup>
      {transfers.length > 1 ? (
        <SelectField
          label="Transfer to pay back"
          value={String(transfers.indexOf(transfer))}
          options={transfers.map(({ network, asset, limit }, index) => ({
            value: String(index),
            label: `${describeAmount(registry, asset, limit)} on ${networkName(registry, network)}`,
          }))}
          onValueChange={choose}
        />
      ) : null}
      <ArrivedTransfer transfer={transfer} />
      <Alert variant="warning">
        <AlertTriangleIcon />
        <AlertDescription>
          If this payment came from an exchange, the address above belongs to the exchange, not your
          customer. Ask the customer for a refund address.
        </AlertDescription>
      </Alert>
      <div>
        <CopyButton
          value={addressQuestion(registry, paymentRef, transfer)}
          label="Copy a message that asks for an address"
          size="sm"
        />
      </div>
      <TextField
        label="Send the refund to"
        kind="code"
        value={draft.to}
        onValueChange={(to) => {
          setDraft({ ...draft, to, isAddressChecked: false });
        }}
      />
      <TextField
        label="Amount"
        kind="amount"
        value={draft.amount}
        hint={`At most ${describeAmount(registry, transfer.asset, transfer.limit)}`}
        onValueChange={(amount) => {
          setDraft({ ...draft, amount });
        }}
      />
      <CheckboxField
        label="I checked this address with the customer"
        checked={draft.isAddressChecked}
        onCheckedChange={(isAddressChecked) => {
          setDraft({ ...draft, isAddressChecked });
        }}
      />
      <ErrorNotice message={mistake} />
      <div>
        <Button disabled={!draft.isAddressChecked} onClick={review}>
          Review the refund
        </Button>
      </div>
    </FieldGroup>
  );
}

function ArrivedTransfer({ transfer }: { readonly transfer: RefundableTransfer }): ReactElement {
  const { registry } = useConfig();
  const { asset, limit, network, from } = transfer;
  return (
    <p className="text-sm text-pretty text-muted-foreground">
      <strong className="font-medium text-foreground">
        <Amount asset={asset} amount={String(limit)} />
      </strong>{' '}
      arrived on {networkName(registry, network)}
      {from === undefined ? null : (
        <>
          {' '}
          from <Code long>{from}</Code>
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
    <div className="flex flex-col gap-4">
      <h3 className="text-sm font-semibold">Your wallet will send</h3>
      <p className="text-lg font-semibold">
        <Amount asset={refund.asset} amount={refund.amount} />{' '}
        <span className="text-sm font-normal text-muted-foreground">on {place}</span>
      </p>
      <AddressBlock
        label="To this address"
        address={refund.to}
        network={place}
        caseSensitive={false}
        copyable={false}
      />
      <ErrorNotice message={error} />
      {wallets.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No EVM wallet found. Install {walletExamples('eip155')}, or send the refund from another
          wallet and enter its transaction hash below.
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        {wallets.map((wallet, index) => (
          <Button
            key={wallet.key}
            variant={index === 0 ? 'default' : 'outline'}
            busy={busy}
            onClick={() => {
              onSend(wallet, refund);
            }}
          >
            Send with {wallet.name}
          </Button>
        ))}
        <Button variant="ghost" disabled={busy} onClick={onBack}>
          Change it
        </Button>
      </div>
    </div>
  );
}
