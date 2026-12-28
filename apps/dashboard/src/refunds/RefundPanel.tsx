import { Alert, AlertDescription } from '@zkpay/ui/components/alert';
import { Button } from '@zkpay/ui/components/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { CheckboxField } from '@zkpay/ui/components/checkbox-field';
import { AlertTriangleIcon, CircleCheckIcon, Undo2Icon } from 'lucide-react';
import { useEffect, useState, type ReactElement } from 'react';
import { useAccount } from '../account/account.ts';
import type { Payment } from '../api/types.ts';
import { ErrorNotice } from '../components/ErrorNotice.tsx';
import { Amount, Code, TransactionLink } from '../components/values.tsx';
import { useConfig } from '../config.ts';
import { useAction, type Action } from '../hooks/use-action.ts';
import { networkName } from '../payments/registry.ts';
import type { Wallet } from '../wallets.ts';
import { clearRefundRecord, useRefundRecord, type Refund } from './refund-record.ts';
import { RefundForm } from './RefundForm.tsx';
import { RefundHashForm } from './RefundHashForm.tsx';
import { isRefunded, refundableTransfers } from './refundable.ts';
import { saveRefund, sendRefund } from './send-refund.ts';

export interface RefundPanelProps {
  readonly payment: Payment;
  readonly onSaved: (payment: Payment) => void;
  /** Opens the form right away (used only when an existing refund or caller explicitly requests it). */
  readonly defaultOpen?: boolean;
}

export function RefundPanel({ payment, onSaved, defaultOpen = false }: RefundPanelProps): ReactElement | null {
  const record = useRefundRecord(payment.id);
  const refunded = isRefunded(payment);
  const [isOpen, setIsOpen] = useState(defaultOpen);

  if (!refunded && record === undefined && refundableTransfers(payment).length === 0) {
    return null;
  }

  const showContent = refunded || record !== undefined || isOpen;

  return (
    <section aria-labelledby="refund-title">
      <Card>
        <CardHeader>
          <CardTitle id="refund-title">Refund</CardTitle>
          <CardDescription>
            {refunded
              ? 'This payment was refunded from your wallet.'
              : 'A refund is a plain transfer from your own wallet.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {showContent ? (
            refunded ? (
              <SavedRefund payment={payment} />
            ) : (
              <OpenRefund
                payment={payment}
                onSaved={onSaved}
                onReset={() => {
                  setIsOpen(true);
                }}
              />
            )
          ) : (
            <div>
              <Button
                variant="outline"
                onClick={() => {
                  setIsOpen(true);
                }}
              >
                <Undo2Icon />
                Refund this payment
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  );
}

function SavedRefund({ payment }: Pick<RefundPanelProps, 'payment'>): ReactElement {
  const savedHash = payment.owner?.refund_tx_hash ?? undefined;
  const record = useRefundRecord(payment.id);
  const unsavedHash = record?.txHash === savedHash ? undefined : record?.txHash;
  const isRecordDone = record !== undefined && unsavedHash === undefined;

  useEffect(() => {
    if (isRecordDone) clearRefundRecord(payment.id);
  }, [isRecordDone, payment.id]);

  return (
    <>
      <Alert variant="success">
        <CircleCheckIcon />
        <AlertDescription>You paid this customer back.</AlertDescription>
      </Alert>
      {savedHash === undefined ? null : <RefundHash payment={payment} hash={savedHash} />}
      {unsavedHash === undefined ? null : (
        <Alert variant="warning">
          <AlertTriangleIcon />
          <AlertDescription>
            This browser sent another refund of this payment, which zkpay does not have:{' '}
            <Code long>{unsavedHash}</Code>
          </AlertDescription>
        </Alert>
      )}
    </>
  );
}

/** The API keeps the hash without its network, so it links only where there is no doubt. */
function RefundHash({
  payment,
  hash,
}: Pick<RefundPanelProps, 'payment'> & { readonly hash: string }): ReactElement {
  const [network = payment.network, ...others] = new Set(
    payment.transfers.map((transfer) => transfer.network),
  );
  return (
    <p className="text-sm">
      Transaction:{' '}
      {others.length === 0 ? (
        <TransactionLink network={network} hash={hash} />
      ) : (
        <Code long>{hash}</Code>
      )}
    </p>
  );
}

function OpenRefund({
  payment,
  onSaved,
  onReset,
}: Pick<RefundPanelProps, 'payment' | 'onSaved'> & { readonly onReset: () => void }): ReactElement {
  const { client } = useAccount();
  const { registry } = useConfig();
  const record = useRefundRecord(payment.id);
  const send = useAction(async (wallet: Wallet, refund: Refund) => {
    onSaved(await sendRefund({ client, registry, wallet }, payment.id, refund));
  });
  const save = useAction(async (txHash: string) => {
    onSaved(await saveRefund(client, payment.id, txHash));
  });
  const [family = ''] = payment.network.split(':');

  if (record === undefined || send.busy) {
    return <NewRefund payment={payment} family={family} send={send} save={save} />;
  }
  if (record.txHash === undefined) {
    return (
      <UnansweredRefund
        refund={record}
        error={save.error ?? send.error}
        onNotSent={() => {
          onReset();
          clearRefundRecord(payment.id);
        }}
      >
        <RefundHashForm family={family} busy={save.busy} onSave={save.run} />
      </UnansweredRefund>
    );
  }
  const { network, txHash } = record;
  return (
    <>
      <Alert variant="warning">
        <AlertTriangleIcon />
        <AlertDescription>
          The refund is sent, but zkpay has not saved it yet. Nothing will be sent again.
        </AlertDescription>
      </Alert>
      <p className="text-sm">
        Transaction: <TransactionLink network={network} hash={txHash} />
      </p>
      <ErrorNotice message={save.error ?? send.error} />
      <div>
        <Button
          busy={save.busy}
          onClick={() => {
            save.run(txHash);
          }}
        >
          Save it again
        </Button>
      </div>
    </>
  );
}

interface NewRefundProps {
  readonly payment: Payment;
  readonly family: string;
  readonly send: Action<[wallet: Wallet, refund: Refund]>;
  readonly save: Action<[txHash: string]>;
}

function NewRefund({ payment, family, send, save }: NewRefundProps): ReactElement {
  const [first, ...others] = refundableTransfers(payment);
  const [showOtherWay, setShowOtherWay] = useState(false);
  const sendsFromHere = family === 'eip155' && first !== undefined;
  return (
    <div className="flex flex-col gap-5">
      {sendsFromHere ? (
        <RefundForm
          paymentRef={payment.ref}
          transfers={[first, ...others]}
          busy={send.busy}
          error={send.error}
          onSend={send.run}
        />
      ) : (
        <p className="text-sm text-pretty text-muted-foreground">
          Send the refund from your wallet. Ask the customer for the address first, because the one
          that the payment came from can belong to an exchange.
        </p>
      )}
      <div className="flex flex-col gap-3 border-t pt-4">
        <div>
          <Button
            variant="ghost"
            size="sm"
            aria-expanded={showOtherWay}
            onClick={() => {
              setShowOtherWay((open) => !open);
            }}
          >
            I sent the refund another way
          </Button>
        </div>
        {showOtherWay ? (
          <div className="flex flex-col gap-3 rounded-xl border bg-muted p-4">
            <RefundHashForm family={family} busy={save.busy || send.busy} onSave={save.run} />
            <ErrorNotice message={save.error} />
          </div>
        ) : null}
      </div>
    </div>
  );
}

interface UnansweredRefundProps {
  readonly refund: Refund;
  readonly error: string | undefined;
  readonly onNotSent: () => void;
  readonly children: ReactElement;
}

function UnansweredRefund({
  refund,
  error,
  onNotSent,
  children,
}: UnansweredRefundProps): ReactElement {
  const { registry } = useConfig();
  const [hasLooked, setHasLooked] = useState(false);
  return (
    <div className="flex flex-col gap-4">
      <Alert variant="warning">
        <AlertTriangleIcon />
        <AlertDescription>
          <p>
            This page asked your wallet to send{' '}
            <Amount asset={refund.asset} amount={refund.amount} /> to <Code long>{refund.to}</Code>{' '}
            on {networkName(registry, refund.network)}, and doesn&apos;t know if it did. Look at the
            activity in your wallet before you go on.
          </p>
        </AlertDescription>
      </Alert>
      <ErrorNotice message={error} />
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold">If it was sent</h3>
        {children}
      </div>
      <div className="flex flex-col gap-3 border-t pt-4">
        <h3 className="text-sm font-semibold">If it was not sent</h3>
        <CheckboxField
          label="I looked in my wallet, and nothing was sent"
          checked={hasLooked}
          onCheckedChange={setHasLooked}
        />
        <div>
          <Button variant="outline" disabled={!hasLooked} onClick={onNotSent}>
            Start again
          </Button>
        </div>
      </div>
    </div>
  );
}
