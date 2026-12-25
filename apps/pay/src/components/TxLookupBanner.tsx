import { Banner, Link } from '@zkpay/ui';
import type { ComponentProps, ReactElement } from 'react';
import type { TxLookupResult } from '../tx-lookup.ts';

type Look = Pick<ComponentProps<typeof Banner>, 'tone' | 'icon'>;

const INFO: Look = { tone: 'info', icon: 'info' };
const WARNING: Look = { tone: 'warning', icon: 'alert' };
const LOOKS: Readonly<Partial<Record<TxLookupResult['status'], Look>>> = {
  matched: { tone: 'success', icon: 'check' },
  failed: { tone: 'danger', icon: 'alert' },
  pending: INFO,
  unclear: INFO,
};

export function TxLookupBanner({ result }: { readonly result: TxLookupResult }): ReactElement {
  const { status, headline, explanation, recoveryHint, apiEnrichment, explorerTxUrl } = result;
  return (
    <div data-testid="tx-lookup-result" data-tx-status={status}>
      <Banner {...(LOOKS[status] ?? WARNING)}>
        <div className="zk-stack zk-stack--xs">
          <strong>{headline}</strong>
          <span>{explanation}</span>
          {recoveryHint !== undefined ? <span className="zk-field__hint">{recoveryHint}</span> : null}
          {apiEnrichment !== undefined ? (
            <span className="zk-field__hint" data-source="api">
              zkpay payment ref {apiEnrichment.paymentRef}, status {apiEnrichment.status}
            </span>
          ) : null}
          {explorerTxUrl !== undefined ? (
            <Link href={explorerTxUrl} external>
              View transaction on block explorer
            </Link>
          ) : null}
        </div>
      </Banner>
    </div>
  );
}
