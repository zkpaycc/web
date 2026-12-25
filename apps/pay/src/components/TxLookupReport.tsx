import { Banner, Link, useAnnounce } from '@zkpay/ui';
import { useEffect, type ComponentProps, type ReactElement } from 'react';
import type { TxLookupResult } from '../tx-lookup.ts';
import type { TxLookup } from '../use-tx-lookup.ts';

const LOOKING = 'Looking for this transaction on public networks...';

type Look = Pick<ComponentProps<typeof Banner>, 'tone' | 'icon'>;

const WARNING: Look = { tone: 'warning', icon: 'alert' };
const LOOKS: Readonly<Partial<Record<TxLookupResult['status'], Look>>> = {
  matched: { tone: 'success', icon: 'check' },
  failed: { tone: 'danger', icon: 'alert' },
  pending: { tone: 'info', icon: 'info' },
};

function Answer({ result }: { readonly result: TxLookupResult }): ReactElement {
  const { status, headline, explanation, apiEnrichment, explorerTxUrl } = result;
  return (
    <div data-testid="tx-lookup-result" data-tx-status={status}>
      <Banner {...(LOOKS[status] ?? WARNING)}>
        <div className="zk-stack zk-stack--xs">
          <strong>{headline}</strong>
          <span>{explanation}</span>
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

function newsFrom({ isLooking, result }: TxLookup): string | null {
  if (isLooking) return LOOKING;
  return result === null ? null : `${result.headline}. ${result.explanation}`;
}

/** Shows what a lookup does and finds, and announces it. In a dialog it has to be rendered inside `Dialog` to be heard. */
export function TxLookupReport({ lookup }: { readonly lookup: TxLookup }): ReactElement | null {
  const announce = useAnnounce();
  const news = newsFrom(lookup);
  useEffect(() => {
    if (news !== null) announce(news);
  }, [announce, news]);

  if (lookup.isLooking) return <p className="zk-field__hint">{LOOKING}</p>;
  return lookup.result === null ? null : <Answer result={lookup.result} />;
}
