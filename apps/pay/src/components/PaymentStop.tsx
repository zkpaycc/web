import { CopyValue } from '@zkpay/ui/components/copy-value';
import { StopScreen } from '@zkpay/ui/components/stop-screen';
import { Fragment, type ReactNode } from 'react';
import { usePageTitle, useText } from '../language.tsx';
import type { VerificationStop } from '../pipeline.ts';
import { networkOf } from '../registry.ts';

export type FinalStop = Exclude<VerificationStop, { readonly kind: 'rpc_unreachable' }>;

interface StopText {
  readonly heading: string;
  readonly body: string;
}

function useStopText(stop: FinalStop): StopText {
  const { stops: text } = useText();
  switch (stop.kind) {
    case 'damaged':
      return { heading: text.damaged, body: text.damagedNext };
    case 'mixed_case':
      return { heading: text.mixedCase, body: text.mixedCaseNext };
    case 'unsupported':
      return { heading: text.unsupported, body: text.unsupportedNext };
    case 'unknown_term':
      return { heading: text.unknownTerm, body: text.unknownTermNext };
    case 'anchor_failed':
      return { heading: text.dontPay, body: `${text.notZkpay} ${text.tellSeller}` };
    case 'mismatch': {
      const { networkName } = networkOf(stop.decoded);
      const reason = stop.source === 'zkpay' ? text.zkpayDisagrees : text.networkDisagrees(networkName);
      return { heading: text.dontPay, body: `${reason} ${text.tellSeller}` };
    }
  }
}

interface PaymentStopProps {
  readonly stop: FinalStop;
  readonly children?: ReactNode;
}

export function PaymentStop({ stop, children }: PaymentStopProps) {
  const { stops: text } = useText();
  const { heading, body } = useStopText(stop);
  const hosts = stop.kind === 'mismatch' ? stop.hosts : [];
  usePageTitle(heading);
  return (
    <StopScreen heading={heading} body={body}>
      {hosts.length === 0 ? null : (
        <p className="text-sm text-muted-foreground">
          {text.sources}:{' '}
          {hosts.map((host, index) => (
            <Fragment key={host}>
              {index === 0 ? null : ', '}
              <CopyValue long>{host}</CopyValue>
            </Fragment>
          ))}
        </p>
      )}
      {children}
    </StopScreen>
  );
}
