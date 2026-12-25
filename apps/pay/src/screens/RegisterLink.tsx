import { formatExactDecimal } from '@zkpay/i18n';
import type { Asset } from '@zkpay/registry';
import type { RegisterPaymentRequest } from '@zkpay/sdk';
import type { MintedId } from '@zkpay/sdk/mint';
import { Banner, Button, Link, useAnnounce } from '@zkpay/ui';
import { useRef, useState, type ReactElement } from 'react';

const TIMEOUT_MS = 10_000;
const WHAT_NEXT = 'Wait a minute and try again, or forward the money yourself.';

export interface RegisterLinkProps {
  readonly minted: MintedId;
  readonly asset: Asset;
  readonly forwardHref: string;
  readonly apiBaseUrl: string;
  readonly fetchFn: typeof fetch;
}

interface Outcome {
  readonly registered: boolean;
  readonly message: string;
}

function formatMinimum({ sweepThreshold, decimals }: Asset): string {
  return formatExactDecimal(BigInt(sweepThreshold), decimals, 2);
}

async function register({ minted, asset, apiBaseUrl, fetchFn }: RegisterLinkProps): Promise<Outcome> {
  const payment: RegisterPaymentRequest = {
    id: minted.id,
    deposit_address: minted.deposit.address,
  };
  try {
    const response = await fetchFn(`${apiBaseUrl.replace(/\/+$/, '')}/v2/payments`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payment),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.ok) {
      return {
        registered: true,
        message: `Registered. ${asset.symbol} is forwarded automatically once ${formatMinimum(asset)} is waiting. Smaller amounts wait until more arrives, or until you forward them yourself.`,
      };
    }
    const { error } = (await response.json()) as { readonly error: { readonly message: string } };
    return { registered: false, message: `zkpay refused the link: ${error.message} ${WHAT_NEXT}` };
  } catch {
    return { registered: false, message: `Your browser got no answer from zkpay. ${WHAT_NEXT}` };
  }
}

export function RegisterLink(props: RegisterLinkProps): ReactElement {
  const { asset, forwardHref } = props;
  const announce = useAnnounce();
  const panel = useRef<HTMLDivElement>(null);
  const [sending, setSending] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  const handleRegister = async (): Promise<void> => {
    setSending(true);
    setOutcome(null);
    const next = await register(props);
    setSending(false);
    setOutcome(next);
    announce(next.message);
    panel.current?.focus();
  };

  return (
    <div ref={panel} tabIndex={-1} className="zk-stack zk-stack--sm">
      {outcome?.registered === true ? null : (
        <>
          <p className="zk-p">
            Register this link before you send it. {asset.symbol} is then forwarded automatically once{' '}
            {formatMinimum(asset)} is waiting. Our bot doesn&apos;t see money that arrived earlier.
          </p>
          <p className="zk-p">
            If you don&apos;t register it, the money waits at the payment address until someone{' '}
            <Link href={forwardHref} external>
              forwards it in the explorer
            </Link>
            .
          </p>
          <p className="zk-field__hint">
            This sends zkpay the payment id, which holds your address, the network, the coin and any amount
            you set.
          </p>
          <div>
            <Button
              variant="secondary"
              busy={sending}
              onClick={() => {
                void handleRegister();
              }}
            >
              Register this link
            </Button>
          </div>
        </>
      )}
      {outcome !== null ? (
        <Banner tone={outcome.registered ? 'success' : 'danger'} icon={outcome.registered ? 'check' : 'alert'}>
          {outcome.message}
        </Banner>
      ) : null}
    </div>
  );
}
