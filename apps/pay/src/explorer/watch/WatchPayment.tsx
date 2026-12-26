import { Alert, AlertDescription } from '@zkpay/ui/components/alert';
import { Button } from '@zkpay/ui/components/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { TextField } from '@zkpay/ui/components/text-field';
import { useAnnounce } from '@zkpay/ui/components/ui-provider';
import { BookmarkIcon, TriangleAlertIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { useText } from '../../language.tsx';
import type { PaymentTerms } from '../../pipeline.ts';
import { useWatchList } from './use-watch-list.ts';
import { MAX_LABEL_LENGTH, removeWatchEntry, watchPayment } from './watch-store.ts';

export function WatchPayment({ terms: { id, digestHex: key } }: { readonly terms: PaymentTerms }) {
  const { record: text, watchList } = useText();
  const announce = useAnnounce();
  const { entries, isUnavailable, change } = useWatchList();
  const watchButton = useRef<HTMLButtonElement>(null);
  const [typed, setTyped] = useState<string>();
  const entry = entries?.find((watched) => watched.key === key);
  const label = typed ?? entry?.label ?? '';

  const save = async (): Promise<void> => {
    if ((await change(() => watchPayment(id, { label, source: 'record' }))) === undefined) return;
    setTyped(undefined);
    announce(text.watched);
  };
  const remove = async (): Promise<void> => {
    await change(() => removeWatchEntry(key));
    setTyped(undefined);
    announce(watchList.removed);
    watchButton.current?.focus();
  };

  if (isUnavailable) {
    return (
      <Alert role="alert" variant="warning">
        <TriangleAlertIcon />
        <AlertDescription className="text-foreground">{watchList.unavailable}</AlertDescription>
      </Alert>
    );
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>{entry === undefined ? text.watchHeading : text.watched}</CardTitle>
        <CardDescription>{text.watchHint}</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="flex flex-col gap-3 sm:flex-row sm:items-end"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <TextField label={text.watchLabel} maxLength={MAX_LABEL_LENGTH} value={label} onValueChange={setTyped} />
          <div className="flex shrink-0 flex-wrap gap-2">
            <Button ref={watchButton} type="submit" variant="outline">
              <BookmarkIcon className={entry === undefined ? undefined : 'fill-current'} />
              {entry === undefined ? text.watch : text.saveLabel}
            </Button>
            {entry === undefined ? null : (
              <Button variant="ghost" onClick={() => void remove()}>
                {text.unwatch}
              </Button>
            )}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
