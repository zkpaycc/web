import {
  Banner,
  Button,
  CopyButton,
  Dialog,
  Link,
  PasteButton,
  PaymentRefText,
  TextField,
} from '@zkpay/ui';
import { useState, type ReactElement } from 'react';
import {
  lookupTransaction,
  type TxLookupExpectedContext,
  type TxLookupOptions,
  type TxLookupResult,
} from '../tx-lookup.ts';

export interface ProblemSolverDialogProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly expected: TxLookupExpectedContext;
  readonly paymentRef: string;
  readonly explorerRecordHref: string;
  readonly apiBaseUrl: string | null;
  readonly rpcOverrideUrls?: TxLookupOptions['rpcOverrideUrls'];
  readonly fetchFn?: typeof fetch;
  readonly onNavigate?: (href: string) => void;
  readonly onOpenRpcPicker?: () => void;
}

type SolverPath = 'menu' | 'missing' | 'stuck' | 'refund';

function statusTone(status: TxLookupResult['status']): 'success' | 'info' | 'warning' | 'danger' {
  if (status === 'matched') return 'success';
  if (status === 'pending') return 'info';
  if (status === 'failed') return 'danger';
  return 'warning';
}

/**
 * Self-serve payer Problem Solver & client-side TxID lookup (`PAY-10`).
 * Never asks the payer to connect a wallet or sign anything (`D-71`).
 */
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
  const [searching, setSearching] = useState(false);
  const [lookupResult, setLookupResult] = useState<TxLookupResult | null>(null);

  const runLookup = async (hash: string): Promise<void> => {
    const trimmed = hash.trim();
    if (trimmed.length === 0) return;
    setSearching(true);
    try {
      const res = await lookupTransaction(trimmed, {
        expected,
        apiBaseUrl,
        ...(rpcOverrideUrls !== undefined ? { rpcOverrideUrls } : {}),
        ...(fetchFn !== undefined ? { fetchFn } : {}),
      });
      setLookupResult(res);
    } finally {
      setSearching(false);
    }
  };

  const contactBundle =
    lookupResult !== null && lookupResult.txHash.length > 0
      ? `Payment ref: ${paymentRef}\nTransaction: ${lookupResult.txHash}`
      : `Payment ref: ${paymentRef}`;

  const handleClose = (): void => {
    setStep('menu');
    onClose();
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
          <div className="zk-stack">
            <p className="zk-field__hint">
              Everything here checks the blockchain directly in your browser. zkpay will never ask
              you to connect a wallet or sign a message to check or recover a payment.
            </p>
            <Button
              variant="secondary"
              onClick={() => {
                setStep('missing');
              }}
            >
              I sent it, but nothing shows
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setStep('stuck');
              }}
            >
              It&apos;s stuck at the payment address
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setStep('refund');
              }}
            >
              Wrong amount, wrong coin, or I want a refund
            </Button>
          </div>
        ) : null}

        {step === 'missing' ? (
          <div className="zk-stack">
            <p className="zk-field__hint">
              Paste your transaction hash (TxID) from your wallet or exchange. We will inspect it
              directly over public {expected.family} RPCs across networks.
            </p>
            <div className="zk-row">
              <TextField
                label="Transaction hash (TxID)"
                kind="id"
                value={txInput}
                onChange={setTxInput}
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
                  setTxInput(txt);
                  void runLookup(txt);
                }}
              />
              <Button
                variant="primary"
                busy={searching}
                onClick={() => {
                  void runLookup(txInput);
                }}
              >
                Check transaction
              </Button>
            </div>

            {lookupResult !== null ? (
              <div className="zk-stack" data-testid="tx-lookup-result" data-tx-status={lookupResult.status}>
                <Banner tone={statusTone(lookupResult.status)} icon={lookupResult.status === 'matched' ? 'check' : 'alert'}>
                  <div className="zk-stack">
                    <strong>{lookupResult.headline}</strong>
                    <span>{lookupResult.explanation}</span>
                    {lookupResult.recoveryHint !== undefined ? (
                      <span className="zk-field__hint">{lookupResult.recoveryHint}</span>
                    ) : null}
                    {lookupResult.apiEnrichment !== undefined ? (
                      <span className="zk-field__hint" data-source="api">
                        zkpay API status:{' '}
                        {lookupResult.apiEnrichment.status ?? 'recorded'}
                        {lookupResult.apiEnrichment.paymentRef !== undefined
                          ? ` (Ref ${lookupResult.apiEnrichment.paymentRef})`
                          : ''}
                      </span>
                    ) : null}
                  </div>
                </Banner>

                <div className="zk-row">
                  {lookupResult.explorerTxUrl !== undefined ? (
                    <Link href={lookupResult.explorerTxUrl} external>
                      View transaction on explorer
                    </Link>
                  ) : null}
                  {lookupResult.status === 'rpc_error' && onOpenRpcPicker !== undefined ? (
                    <Button
                      variant="secondary"
                      onClick={() => {
                        onClose();
                        onOpenRpcPicker();
                      }}
                    >
                      Change network source
                    </Button>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {step === 'stuck' ? (
          <div className="zk-stack">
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
          <div className="zk-stack">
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

        <div className="zk-card zk-stack">
          <strong>Need to contact the seller or inspect recovery details?</strong>
          <PaymentRefText paymentRef={paymentRef} />
          <div className="zk-row">
            <CopyButton value={contactBundle} label="Copy ref & details for seller" />
            <Link
              href={explorerRecordHref}
              onClick={navigateRecord}
            >
              Open read-only record (/x)
            </Link>
          </div>
        </div>

        {step !== 'menu' ? (
          <Button
            variant="quiet"
            onClick={() => {
              setStep('menu');
            }}
          >
            Back to problem choices
          </Button>
        ) : null}
      </div>
    </Dialog>
  );
}
