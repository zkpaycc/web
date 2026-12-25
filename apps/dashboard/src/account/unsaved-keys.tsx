import { Banner, Button, CopyButton } from '@zkpay/ui';
import { createContext, useContext, useMemo, useState, type ReactElement } from 'react';
import type { CreatedApiKey } from '../api/types.ts';

/** Keys that were created together. */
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
    <section className="zk-stack" aria-label="New API keys">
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
    <Banner tone="warning" icon="key">
      <div className="zk-stack zk-stack--sm">
        <strong>Save this now. You won&apos;t see it again.</strong>
        <pre className="zk-mono">{text}</pre>
        <span>
          Keep it in the .env file of your server. The key of your owner wallet never belongs there.
        </span>
        <div className="zk-row">
          <CopyButton value={text} label="Copy" variant="primary" />
          <Button onClick={onSaved}>I saved it</Button>
        </div>
      </div>
    </Banner>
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
