import { parse } from '@zkpay/core';
import { Button } from '@zkpay/ui/components/button';
import { TextField } from '@zkpay/ui/components/text-field';
import { useState, type ReactElement } from 'react';

export interface RefundHashFormProps {
  readonly family: string;
  readonly busy: boolean;
  readonly onSave: (txHash: string) => void;
}

export function RefundHashForm({ family, busy, onSave }: RefundHashFormProps): ReactElement {
  const [typed, setTyped] = useState('');
  const [mistake, setMistake] = useState<string>();

  const save = (): void => {
    const txHash = typed.trim();
    if (isTransactionHash(txHash, family)) onSave(txHash);
    else setMistake('This is not a transaction hash of this network. Copy it from your wallet.');
  };

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <TextField
        label="Transaction hash of the refund"
        kind="code"
        className="flex-1"
        value={typed}
        onValueChange={(next) => {
          setTyped(next);
          setMistake(undefined);
        }}
        error={mistake}
      />
      <Button variant="outline" busy={busy} disabled={typed.trim() === ''} onClick={save}>
        Save the refund
      </Button>
    </div>
  );
}

function isTransactionHash(text: string, family: string): boolean {
  const parsed = parse(text);
  return (
    parsed.kind === 'candidates' &&
    parsed.items.some((item) => item.kind === 'txHash' && item.families.includes(family))
  );
}
