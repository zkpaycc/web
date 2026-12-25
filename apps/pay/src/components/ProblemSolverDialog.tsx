import {
  Banner,
  Button,
  CopyButton,
  Dialog,
  Icon,
  Link,
  PasteButton,
  PaymentRefText,
  TextField,
} from '@zkpay/ui';
import { useState, type ReactElement } from 'react';
import type { RpcOverrides } from '../rpc.ts';
import type { TxLookupExpectedContext } from '../tx-verdict.ts';
import { useTxLookup } from '../use-tx-lookup.ts';
import { TxLookupReport } from './TxLookupReport.tsx';

export interface ProblemSolverDialogProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly expected: TxLookupExpectedContext;
  readonly paymentRef: string;
  readonly explorerRecordHref: string;
  readonly apiBaseUrl: string | null;
  readonly rpcOverrideUrls?: RpcOverrides;
  readonly fetchFn?: typeof fetch;
  readonly onNavigate?: (href: string) => void;
  readonly onOpenRpcPicker?: () => void;
}

type SolverPath = 'menu' | 'missing' | 'stuck' | 'refund';

export function ProblemSolverDialog({
  open,
  onClose,
  expected,
  paymentRef,
  explorerRecordHref,
  apiBaseUrl,
  rpcOverrideUrls,
  fetchFn,
  onNavigate,
  onOpenRpcPicker,
}: ProblemSolverDialogProps): ReactElement {
  const [step, setStep] = useState<SolverPath>('menu');
  const [txInput, setTxInput] = useState('');
  const txLookup = useTxLookup({
    expected,
    paymentRef,
    apiBaseUrl,
    ...(rpcOverrideUrls !== undefined ? { rpcOverrideUrls } : {}),
    ...(fetchFn !== undefined ? { fetchFn } : {}),
  });

  const changeTxInput = (next: string): void => {
    setTxInput(next);
    txLookup.clear();
  };

  const checkTransaction = (hash: string): void => {
    if (hash.trim().length > 0) void txLookup.lookUp(hash);
  };

  const contactBundle =
    txLookup.result === null || txLookup.result.status === 'invalid_hash'
      ? `Payment ref: ${paymentRef}`
      : `Payment ref: ${paymentRef}\nTransaction: ${txLookup.result.txHash}`;

  const close = (): void => {
    txLookup.clear();
    onClose();
  };

  const handleClose = (): void => {
    setStep('menu');
    close();
  };

  const navigateRecord = (): void => {
    onClose();
    if (onNavigate !== undefined) {
      onNavigate(explorerRecordHref);
    }
  };

  return (
    <Dialog open={open} onClose={handleClose} title="Problem with your payment?">
      <div className="zk-stack">
        {step === 'menu' ? (
          <div className="zk-stack zk-stack--sm">
            <p className="zk-field__hint">
              Checks run directly in your browser against public RPCs. zkpay will never ask you to
              connect a wallet or sign a message to check or recover a payment.
            </p>
            <button
              type="button"
              className="zk-action-card"
              onClick={() => {
                setStep('missing');
              }}
            >
              <strong>I sent it, but nothing shows</strong>
              <Icon name="chevron-end" className="zk-icon--sm" />
            </button>
            <button
              type="button"
              className="zk-action-card"
              onClick={() => {
                setStep('stuck');
              }}
            >
              <strong>It&apos;s stuck at the payment address</strong>
              <Icon name="chevron-end" className="zk-icon--sm" />
            </button>
            <button
              type="button"
              className="zk-action-card"
              onClick={() => {
                setStep('refund');
              }}
            >
              <strong>Wrong amount, wrong coin, or I want a refund</strong>
              <Icon name="chevron-end" className="zk-icon--sm" />
            </button>
          </div>
        ) : null}

        {step === 'missing' ? (
          <div className="zk-stack">
            <p className="zk-field__hint">
              Paste the transaction hash (TxID) from your wallet or exchange. Your browser looks it up
              on public networks.
            </p>
            <div className="zk-inline-form">
              <TextField
                label="Transaction hash (TxID)"
                kind="id"
                value={txInput}
                onChange={changeTxInput}
                placeholder={
                  expected.family === 'eip155'
                    ? '0x...'
                    : expected.family === 'solana'
                      ? 'Solana signature...'
                      : 'Sui transaction digest...'
                }
              />
              <PasteButton
                onPasteText={(txt) => {
                  changeTxInput(txt);
                  checkTransaction(txt);
                }}
              />
              <Button
                variant="primary"
                busy={txLookup.isLooking}
                onClick={() => {
                  checkTransaction(txInput);
                }}
              >
                Check transaction
              </Button>
            </div>

            <TxLookupReport lookup={txLookup} />
            {txLookup.result?.status === 'rpc_error' && onOpenRpcPicker !== undefined ? (
              <Button
                variant="secondary"
                onClick={() => {
                  close();
                  onOpenRpcPicker();
                }}
              >
                Change network source
              </Button>
            ) : null}
          </div>
        ) : null}

        {step === 'stuck' ? (
          <div className="zk-stack zk-stack--sm">
            <Banner tone="info" icon="info">
              You don&apos;t need to do anything. Money at the payment address can only go to the
              recipient&apos;s address, and they can send it on at any time.
            </Banner>
            <p className="zk-field__hint">
              Never connect your wallet or sign a message on any page claiming to &quot;unlock&quot;
              or &quot;recover&quot; your payment.
            </p>
          </div>
        ) : null}

        {step === 'refund' ? (
          <div className="zk-stack zk-stack--sm">
            <Banner tone="info" icon="info">
              zkpay never holds funds. Anything sent to this payment address (overpayments, partial
              amounts, or a different coin) can only move to the recipient&apos;s bound address, so
              only the seller can credit or refund it.
            </Banner>
            <p className="zk-field__hint">
              For a partial payment, you can simply send the remaining amount to the same payment
              address.
            </p>
          </div>
        ) : null}

        <div className="zk-card zk-card--subtle zk-stack zk-stack--sm">
          <strong>Need to contact the seller or inspect recovery details?</strong>
          <PaymentRefText paymentRef={paymentRef} />
          <div className="zk-row">
            <CopyButton value={contactBundle} label="Copy ref & details for seller" />
            <Link href={explorerRecordHref} onClick={navigateRecord}>
              Open read-only record (/x)
            </Link>
          </div>
        </div>

        {step !== 'menu' ? (
          <div>
            <Button
              variant="quiet"
              onClick={() => {
                setStep('menu');
              }}
            >
              <Icon name="chevron-start" className="zk-icon--sm" />
              <span>Back to problem choices</span>
            </Button>
          </div>
        ) : null}
      </div>
    </Dialog>
  );
}
