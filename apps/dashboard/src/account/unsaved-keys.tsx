import { Alert, AlertActions, AlertDescription, AlertTitle } from '@zkpay/ui/components/alert';
import { Button } from '@zkpay/ui/components/button';
import { CopyButton } from '@zkpay/ui/components/copy-button';
import { KeyRoundIcon } from 'lucide-react';
import { createContext, useContext, useMemo, useState, type ReactElement } from 'react';
import type { CreatedApiKey } from '../api/types.ts';

export type KeyBatch = readonly CreatedApiKey[];

export interface UnsavedKeys {
  readonly batches: readonly KeyBatch[];
  readonly keep: (batch: KeyBatch) => void;
  readonly forget: (batch: KeyBatch) => void;
  readonly forgetAll: () => void;
}

export const UnsavedKeysContext = createContext<UnsavedKeys | undefined>(undefined);

/** The API shows a new key once, so the page holds it until the merchant says that it is saved. */
export function useUnsavedKeysStore(): UnsavedKeys {
  const [batches, setBatches] = useState<readonly KeyBatch[]>([]);
  return useMemo(
    () => ({
      batches,
      keep: (batch) => {
        if (batch.length > 0) setBatches((kept) => [...kept, batch]);
      },
      forget: (batch) => {
        setBatches((kept) => kept.filter((other) => other !== batch));
      },
      forgetAll: () => {
        setBatches([]);
      },
    }),
    [batches],
  );
}

export function useUnsavedKeys(): UnsavedKeys {
  const keys = useContext(UnsavedKeysContext);
  if (keys === undefined) throw new Error('useUnsavedKeys needs an UnsavedKeysContext around it');
  return keys;
}

export function UnsavedKeysPanel(): ReactElement | null {
  const { batches, forget } = useUnsavedKeys();
  if (batches.length === 0) return null;
  return (
    <section className="flex flex-col gap-3" aria-label="New API keys">
      {batches.map((batch) => (
        <UnsavedBatch
          key={batch[0]?.id}
          batch={batch}
          onSaved={() => {
            forget(batch);
          }}
        />
      ))}
    </section>
  );
}

interface UnsavedBatchProps {
  readonly batch: KeyBatch;
  readonly onSaved: () => void;
}

function UnsavedBatch({ batch, onSaved }: UnsavedBatchProps): ReactElement {
  const text = envLines(batch);
  return (
    <Alert variant="warning">
      <KeyRoundIcon />
      <AlertTitle>Save this now. You won&apos;t see it again.</AlertTitle>
      <AlertDescription>
        <pre
          dir="ltr"
          translate="no"
          className="overflow-x-auto rounded-lg border bg-card p-3 font-mono text-xs text-foreground"
        >
          {text}
        </pre>
        <p>Keep it in the .env file of your server. The key of your owner wallet never belongs there.</p>
      </AlertDescription>
      <AlertActions>
        <CopyButton value={text} label="Copy" variant="outline" size="sm" />
        <Button variant="outline" size="sm" onClick={onSaved}>
          I saved it
        </Button>
      </AlertActions>
    </Alert>
  );
}

/** One server uses one key at a time, so of a pair the live one waits behind a comment sign. */
function envLines(batch: KeyBatch): string {
  const [first, ...others] = batch.toSorted((a, b) => Number(b.test_mode) - Number(a.test_mode));
  return [
    `ZKPAY_API_KEY=${first?.key ?? ''}`,
    ...others.flatMap(({ key }) => ['# Switch to live mode when you are ready:', `# ZKPAY_API_KEY=${key}`]),
  ].join('\n');
}
