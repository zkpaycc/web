import { paymentRef } from '@zkpay/core';
import { ChainMark } from '@zkpay/ui/brand/chain-mark';
import { Alert, AlertDescription } from '@zkpay/ui/components/alert';
import { Button, buttonVariants } from '@zkpay/ui/components/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { CopyValue } from '@zkpay/ui/components/copy-value';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@zkpay/ui/components/empty';
import { Link } from '@zkpay/ui/components/link';
import { Skeleton } from '@zkpay/ui/components/skeleton';
import { useAnnounce } from '@zkpay/ui/components/ui-provider';
import { focusTarget } from '@zkpay/ui/lib/focus-target';
import { BookmarkIcon, TriangleAlertIcon, XIcon } from 'lucide-react';
import { memo, useCallback, useId, useRef } from 'react';
import { hexToBytes } from 'viem';
import { DownloadButton } from '../../components/DownloadButton.tsx';
import { usePayEnvironment } from '../../environment.ts';
import { useLanguage, useText, type Language } from '../../language.tsx';
import { coinName, formatMoney } from '../../money.ts';
import { readPaymentTerms, type PaymentTerms } from '../../pipeline.ts';
import { ImportList } from './ImportList.tsx';
import { useWatchList } from './use-watch-list.ts';
import { exportCsv, exportJson } from './watch-files.ts';
import { removeWatchEntry } from './watch-store.ts';

const EXPORT_NAME = 'zkpay-watch-list';

function describeTerms(terms: PaymentTerms | undefined, language: Language): string {
  const { stops, watchList: text } = language.text;
  if (terms === undefined) return stops.unsupported;
  const { coin, decoded, display } = terms;
  const { amount } = decoded.terms;
  return amount === undefined
    ? text.takesAny(coinName(coin, language), display.networkName)
    : text.asksFor(formatMoney(amount, coin, language), display.networkName);
}

interface WatchedPaymentProps {
  readonly digestHex: string;
  readonly id: string;
  readonly label: string | undefined;
  readonly canForward: boolean;
  readonly onRemove: (digestHex: string, row: HTMLLIElement | null) => Promise<void>;
}

/** Takes plain values, because each change of the list makes new entries, and those would draw every row again. */
const WatchedPayment = memo(function WatchedPayment({ digestHex, id, label, canForward, onRemove }: WatchedPaymentProps) {
  const language = useLanguage();
  const { watchList: text } = language.text;
  const { href } = usePayEnvironment();
  const nameId = useId();
  const reading = readPaymentTerms(id, 'explorer');
  const terms = reading.ok ? reading.terms : undefined;
  const ref = paymentRef(hexToBytes(`0x${digestHex}`));

  return (
    <li className="flex items-start gap-1 py-3 sm:items-center">
      <div className="flex min-w-0 grow flex-col gap-x-4 gap-y-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex min-h-11 items-center gap-3 rounded-lg hover:bg-accent">
          <ChainMark network={terms?.display.networkName ?? ''} className="size-8 text-muted-foreground" />
          <div className="min-w-0 text-sm">
            <Link
              id={nameId}
              href={href(`/x/${id}`)}
              className="font-medium wrap-anywhere text-primary underline decoration-1 underline-offset-4 after:absolute after:inset-0 hover:decoration-2"
            >
              {label ?? <CopyValue>{ref}</CopyValue>}
            </Link>
            <p className="text-pretty text-muted-foreground">
              <span className="block">{describeTerms(terms, language)}</span>
              {label === undefined ? null : <CopyValue>{ref}</CopyValue>}
            </p>
          </div>
        </div>
        {canForward && terms !== undefined ? (
          <Link
            href={href(`/x/${id}`, { area: 'forward' })}
            aria-describedby={nameId}
            className={buttonVariants({ variant: 'outline', className: 'ms-11 self-start sm:ms-0 sm:self-auto' })}
          >
            {text.forward}
          </Link>
        ) : null}
      </div>
      <Button
        variant="ghost"
        size="icon"
        aria-label={text.remove}
        aria-describedby={nameId}
        onClick={({ currentTarget }) => void onRemove(digestHex, currentTarget.closest('li'))}
      >
        <XIcon />
      </Button>
    </li>
  );
});

function NothingWatched() {
  const { watchList: text } = useText();
  return (
    <Empty className="py-8">
      <EmptyHeader>
        <EmptyMedia>
          <BookmarkIcon />
        </EmptyMedia>
        <EmptyTitle>{text.empty}</EmptyTitle>
        <EmptyDescription>{text.emptyNext}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

export function WatchList({ canForward }: { readonly canForward: boolean }) {
  const { watchList: text } = useText();
  const announce = useAnnounce();
  const { entries, isUnavailable, change } = useWatchList();
  const headingId = useId();
  const heading = useRef<HTMLHeadingElement>(null);

  const remove = useCallback(
    async (digestHex: string, row: HTMLLIElement | null): Promise<void> => {
      const neighbour = (row?.nextElementSibling ?? row?.previousElementSibling)?.querySelector('a') ?? heading.current;
      if (neighbour !== null) focusTarget(neighbour);
      await change(() => removeWatchEntry(digestHex));
      announce(text.removed);
    },
    [change, announce, text],
  );

  if (isUnavailable) {
    return (
      <Alert variant="warning">
        <TriangleAlertIcon />
        <AlertDescription className="text-foreground">{text.unavailable}</AlertDescription>
      </Alert>
    );
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle ref={heading} id={headingId}>
          {text.heading}
        </CardTitle>
        <CardDescription>{text.hint}</CardDescription>
      </CardHeader>
      <CardContent>
        {entries === undefined ? <Skeleton className="h-52 rounded-2xl" /> : null}
        {entries?.length === 0 ? <NothingWatched /> : null}
        {entries === undefined || entries.length === 0 ? null : (
          <>
            <ul aria-labelledby={headingId} className="-my-3 divide-y">
              {entries.map(({ key, id, label }) => (
                <WatchedPayment
                  key={key}
                  digestHex={key}
                  id={id}
                  label={label}
                  canForward={canForward}
                  onRemove={remove}
                />
              ))}
            </ul>
            <div className="border-t pt-2">
              <div className="-mx-3 -mb-2 flex flex-wrap">
                <DownloadButton
                  variant="ghost"
                  label={text.downloadJson}
                  fileName={EXPORT_NAME}
                  fileType="json"
                  content={() => exportJson(entries)}
                />
                <DownloadButton
                  variant="ghost"
                  label={text.downloadCsv}
                  fileName={EXPORT_NAME}
                  fileType="csv"
                  content={() => exportCsv(entries)}
                />
              </div>
            </div>
          </>
        )}
      </CardContent>
      <CardFooter className="border-t [.border-t]:pt-2">
        <ImportList change={change} />
      </CardFooter>
    </Card>
  );
}
