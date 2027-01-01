import { Button } from '@zkpay/ui/components/button';
import { CopyValue } from '@zkpay/ui/components/copy-value';
import { StopScreen } from '@zkpay/ui/components/stop-screen';
import { Fragment, type ReactNode } from 'react';
import { usePayEnvironment } from '../environment.ts';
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
    case 'anchor_failed': {
      const isNotListed = stop.reason === 'not-listed';
      return { heading: text.dontPay, body: isNotListed ? text.notListed : `${text.notZkpay} ${text.tellSeller}` };
    }
    case 'other_contract':
      return { heading: text.dontPay, body: text.otherContract(networkOf(stop.decoded).networkName) };
    case 'mismatch': {
      const { networkName } = networkOf(stop.decoded);
      const reason = stop.source === 'zkpay' ? text.zkpayDisagrees : text.networkDisagrees(networkName);
      return { heading: text.dontPay, body: `${reason} ${text.tellSeller}` };
    }
  }
}

interface ChangeSourceProps {
  readonly caip2: string;
  readonly refusedHosts: readonly string[];
}

function ChangeSource({ caip2, refusedHosts }: ChangeSourceProps) {
  const { warnings: text } = useText();
  const { changeSource } = usePayEnvironment();
  return (
    <Button
      variant="outline"
      onClick={() => {
        changeSource(caip2, refusedHosts);
      }}
    >
      {text.changeSource}
    </Button>
  );
}

interface PaymentStopProps {
  readonly stop: FinalStop;
  readonly children?: ReactNode;
}

export function PaymentStop({ stop, children }: PaymentStopProps) {
  const { stops: text } = useText();
  const { heading, body } = useStopText(stop);
  const hosts = 'hosts' in stop ? stop.hosts : [];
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
      {stop.kind === 'other_contract' ? (
        <ChangeSource caip2={networkOf(stop.decoded).caip2} refusedHosts={stop.hosts} />
      ) : null}
      {children}
    </StopScreen>
  );
}
