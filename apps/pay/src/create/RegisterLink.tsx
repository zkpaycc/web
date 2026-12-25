import type { Asset } from '@zkpay/registry';
import { Alert, AlertActions, AlertDescription, AlertTitle } from '@zkpay/ui/components/alert';
import { Button } from '@zkpay/ui/components/button';
import { focusTarget } from '@zkpay/ui/lib/focus-target';
import { CircleCheckIcon, InfoIcon, OctagonXIcon } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { usePayEnvironment } from '../environment.ts';
import { useLanguage } from '../language.tsx';
import { formatMoney } from '../money.ts';
import { registerPayment, type RegisterAnswer } from '../zkpay-api.ts';
import type { CreatedLink } from './create-link.ts';

interface RegisterLinkProps {
  readonly apiBaseUrl: string;
  readonly link: CreatedLink;
  readonly asset: Asset;
  readonly forwardLink: ReactNode;
}

export function RegisterLink({ apiBaseUrl, link: { minted, terms }, asset, forwardLink }: RegisterLinkProps) {
  const language = useLanguage();
  const { create: text } = language.text;
  const { fetchFn } = usePayEnvironment();
  const panel = useRef<HTMLDivElement>(null);
  const [isSending, setIsSending] = useState(false);
  const [answer, setAnswer] = useState<RegisterAnswer>();
  const minimum = formatMoney(BigInt(asset.sweepThreshold), terms.coin, language);

  const register = async (): Promise<void> => {
    setIsSending(true);
    setAnswer(undefined);
    const payment = { id: minted.id, deposit_address: minted.deposit.address };
    const next = await registerPayment(apiBaseUrl, payment, fetchFn);
    setIsSending(false);
    setAnswer(next);
    if (next.kind === 'registered' && panel.current !== null) focusTarget(panel.current);
  };

  return (
    <div ref={panel} className="flex flex-col gap-3 outline-none">
      {answer?.kind === 'registered' ? (
        <Alert variant="success">
          <CircleCheckIcon />
          <AlertTitle>{text.registered}</AlertTitle>
          <AlertDescription className="text-foreground">{text.registeredNext(asset.symbol, minimum)}</AlertDescription>
        </Alert>
      ) : (
        <Alert variant="info">
          <InfoIcon />
          <AlertTitle>{text.registerHeading}</AlertTitle>
          <AlertDescription className="text-foreground">
            <p>{text.registerWhy(asset.symbol, minimum)}</p>
            <p>
              {text.registerOtherwise} {forwardLink}
            </p>
            <p className="text-muted-foreground">{text.registerPrivacy}</p>
          </AlertDescription>
          <AlertActions>
            <Button variant="outline" busy={isSending} onClick={() => void register()}>
              {text.register}
            </Button>
          </AlertActions>
        </Alert>
      )}
      {answer === undefined || answer.kind === 'registered' ? null : (
        <Alert role="alert" variant="destructive">
          <OctagonXIcon />
          <AlertTitle>{answer.kind === 'refused' ? text.registerRefused : text.registerFailed}</AlertTitle>
          <AlertDescription className="text-foreground">
            {answer.kind === 'refused' ? (
              <p>
                {text.zkpaySays}:{' '}
                <q lang="en" dir="ltr">
                  {answer.reason}
                </q>
              </p>
            ) : null}
            <p>{text.registerNext}</p>
          </AlertDescription>
        </Alert>
      )}
    </div>
  );
}
