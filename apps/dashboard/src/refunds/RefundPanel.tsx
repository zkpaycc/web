import { Banner, Button, Checkbox, Disclosure } from '@zkpay/ui';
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
}

/** Pays a customer back once. What can be done next follows from what was already sent and saved. */
export function RefundPanel(props: RefundPanelProps): ReactElement | null {
  const { payment } = props;
  const record = useRefundRecord(payment.id);
  if (!isRefunded(payment) && record === undefined && refundableTransfers(payment).length === 0) {
    return null;
  }
  return (
    <section className="zk-card zk-stack" aria-labelledby="refund-title">
      <h2 id="refund-title">Refund</h2>
      {isRefunded(payment) ? <SavedRefund payment={payment} /> : <OpenRefund {...props} />}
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
      <Banner tone="success" icon="check">
        You paid this customer back.
      </Banner>
      {savedHash === undefined ? null : <RefundHash payment={payment} hash={savedHash} />}
      {unsavedHash === undefined ? null : (
        <Banner tone="warning" icon="alert">
          This browser sent another refund of this payment, which zkpay does not have:{' '}
          <Code>{unsavedHash}</Code>
        </Banner>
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
    <p>
      Transaction:{' '}
      {others.length === 0 ? <TransactionLink network={network} hash={hash} /> : <Code>{hash}</Code>}
    </p>
  );
}

function OpenRefund({ payment, onSaved }: RefundPanelProps): ReactElement {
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
      <Banner tone="warning" icon="alert">
        The refund is sent, but zkpay has not saved it yet. Nothing will be sent again.
      </Banner>
      <p>
        Transaction: <TransactionLink network={network} hash={txHash} />
      </p>
      <ErrorNotice message={save.error ?? send.error} />
      <div>
        <Button
          variant="primary"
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
  const sendsFromHere = family === 'eip155' && first !== undefined;
  return (
    <>
      <p>A refund is a plain transfer from your own wallet.</p>
      {sendsFromHere ? (
        <RefundForm
          paymentRef={payment.ref}
          transfers={[first, ...others]}
          busy={send.busy}
          error={send.error}
          onSend={send.run}
        />
      ) : (
        <p>
          Send the refund from your wallet. Ask the customer for the address first, because the one
          that the payment came from can belong to an exchange.
        </p>
      )}
      <Disclosure label="I sent the refund another way">
        <div className="zk-stack zk-stack--sm">
          <RefundHashForm family={family} busy={save.busy || send.busy} onSave={save.run} />
          <ErrorNotice message={save.error} />
        </div>
      </Disclosure>
    </>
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
    <>
      <Banner tone="warning" icon="alert">
        This page asked your wallet to send{' '}
        <Amount asset={refund.asset} amount={refund.amount} /> to <Code>{refund.to}</Code> on{' '}
        {networkName(registry, refund.network)}, and doesn&apos;t know if it did. Look at the activity
        in your wallet before you go on.
      </Banner>
      <ErrorNotice message={error} />
      <h3>If it was sent</h3>
      {children}
      <h3>If it was not sent</h3>
      <Checkbox checked={hasLooked} onChange={setHasLooked}>
        I looked in my wallet, and nothing was sent
      </Checkbox>
      <div>
        <Button disabled={!hasLooked} onClick={onNotSent}>
          Start again
        </Button>
      </div>
    </>
  );
}
