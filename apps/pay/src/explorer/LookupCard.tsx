import { Button } from '@zkpay/ui/components/button';
import { Card, CardContent } from '@zkpay/ui/components/card';
import { CopyValue } from '@zkpay/ui/components/copy-value';
import { Link } from '@zkpay/ui/components/link';
import { PasteButton } from '@zkpay/ui/components/paste-button';
import { TextField } from '@zkpay/ui/components/text-field';
import { useNavigate } from '@zkpay/ui/components/ui-provider';
import { cn } from 'cn';
import { SearchIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { TxLookupReport } from '../components/TxLookupReport.tsx';
import { usePayEnvironment } from '../environment.ts';
import { useText } from '../language.tsx';
import { useTxLookup } from '../use-tx-lookup.ts';
import { HistoryChoice } from './HistoryChoice.tsx';
import { readLookup, type LookupTarget } from './lookup.ts';
import { useFasterHistory } from './zkpay-history.ts';

function useRefusal(target: LookupTarget | undefined): ReactNode {
  const { explorer: text } = useText();
  if (target?.kind === 'refused') return text.refused[target.reason];
  if (target?.kind !== 'wallet_request') return undefined;
  return (
    <>
      {text.walletRequest} <CopyValue className="break-all">{target.address}</CopyValue>
    </>
  );
}

export function LookupCard({ isPageHeading }: { readonly isPageHeading: boolean }) {
  const { explorer: text } = useText();
  const { apiBaseUrl, fetchFn, options, href } = usePayEnvironment();
  const navigate = useNavigate();
  const history = useFasterHistory();
  const lookup = useTxLookup({
    apiBaseUrl: history.isOn ? apiBaseUrl : null,
    fetchFn,
    ...(options.rpcOverrideUrls === undefined ? {} : { rpcOverrideUrls: options.rpcOverrideUrls }),
  });
  const [typed, setTyped] = useState('');
  const [target, setTarget] = useState<LookupTarget>();
  const refusal = useRefusal(target);
  const Heading = isPageHeading ? 'h1' : 'h2';

  const change = (next: string): void => {
    setTyped(next);
    setTarget(undefined);
    lookup.clear();
  };

  const lookUp = async (input: string): Promise<void> => {
    const found = readLookup(input);
    setTarget(found);
    if (found?.kind === 'open') navigate?.(href(found.path));
    if (found?.kind !== 'transaction') return;
    const { hash, addressPath, isRatherAnAddress } = found;
    const result = await lookup.lookUp(hash);
    if (result?.status === 'not_found' && isRatherAnAddress && addressPath !== undefined) navigate?.(href(addressPath));
  };

  const canBeAnAddress =
    target?.kind === 'transaction' && lookup.result?.foundNetworkCaip2 === undefined ? target.addressPath : undefined;

  return (
    <Card>
      <CardContent className="gap-6">
        <div className="flex flex-col gap-2">
          <Heading className={cn('font-semibold text-balance', isPageHeading ? 'text-2xl' : 'text-lg')}>
            {text.heading}
          </Heading>
          <p className="max-w-2xl text-pretty text-muted-foreground">{text.intro}</p>
        </div>
        <form
          role="search"
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            void lookUp(typed);
          }}
        >
          <TextField kind="code" label={text.field} error={refusal} value={typed} onValueChange={change} />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" busy={lookup.isLooking}>
              <SearchIcon />
              {text.lookUp}
            </Button>
            <PasteButton
              onPaste={(pasted) => {
                change(pasted);
                void lookUp(pasted);
              }}
            />
          </div>
        </form>
        <TxLookupReport lookup={lookup} />
        {canBeAnAddress === undefined ? null : (
          <p className="text-sm text-pretty">
            {text.maybeAddress} <Link href={href(canBeAnAddress)}>{text.openAsAddress}</Link>
          </p>
        )}
        <HistoryChoice history={history} />
      </CardContent>
    </Card>
  );
}
