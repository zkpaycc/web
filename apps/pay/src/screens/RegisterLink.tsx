import type { MintedId } from '@zkpay/sdk/mint';
import { Banner, Button } from '@zkpay/ui';
import { useState, type ReactElement } from 'react';

const WHAT_NEXT = 'Try again, or forward the money yourself.';

export interface RegisterLinkProps {
  readonly minted: MintedId;
  /** What has to be waiting before our bot forwards it, such as "1.00 USDC". */
  readonly minimum: string;
  readonly apiBaseUrl: string;
  readonly fetchFn: typeof fetch;
}

async function refusal(response: Response): Promise<string> {
  const answer = (await response.json().catch(() => null)) as {
    readonly error?: { readonly message?: string };
  } | null;
  return (
    answer?.error?.message ??
    `zkpay answered with status ${String(response.status)}. ${WHAT_NEXT}`
  );
}

/** Resolves to what went wrong, or to null. */
async function register({ minted, apiBaseUrl, fetchFn }: RegisterLinkProps): Promise<string | null> {
  try {
    const response = await fetchFn(`${apiBaseUrl.replace(/\/+$/, '')}/v2/payments`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: minted.id, deposit_address: minted.deposit.address }),
    });
    return response.ok ? null : await refusal(response);
  } catch {
    return `zkpay did not answer. ${WHAT_NEXT}`;
  }
}

export function RegisterLink(props: RegisterLinkProps): ReactElement {
  const [status, setStatus] = useState<'new' | 'sending' | 'registered'>('new');
  const [problem, setProblem] = useState<string | null>(null);

  const handleRegister = async (): Promise<void> => {
    setStatus('sending');
    setProblem(null);
    const reason = await register(props);
    setProblem(reason);
    setStatus(reason === null ? 'registered' : 'new');
  };

  if (status === 'registered') {
    return (
      <Banner tone="success" icon="check">
        Registered. Our bot forwards the money to you once {props.minimum} is waiting.
      </Banner>
    );
  }
  return (
    <div className="zk-stack zk-stack--sm">
      <p className="zk-p">
        Our bot doesn&apos;t know about this link, so the money waits until someone forwards it in
        the explorer. Register the link, and our bot does that for you once {props.minimum} is
        waiting.
      </p>
      <p className="zk-field__hint">
        This sends zkpay the payment id. It holds your address, the network, the coin and the amount.
      </p>
      <div>
        <Button
          variant="secondary"
          busy={status === 'sending'}
          onClick={() => {
            void handleRegister();
          }}
        >
          Register this link
        </Button>
      </div>
      {problem !== null ? <Banner tone="danger" icon="alert">{problem}</Banner> : null}
    </div>
  );
}
