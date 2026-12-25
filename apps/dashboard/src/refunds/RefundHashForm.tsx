import { parse } from '@zkpay/core';
import { Button, TextField } from '@zkpay/ui';
import { useState, type ReactElement } from 'react';

export interface RefundHashFormProps {
  readonly family: string;
  readonly busy: boolean;
  readonly onSave: (txHash: string) => void;
}

/** Takes the hash of a refund that was sent outside this page. */
export function RefundHashForm({ family, busy, onSave }: RefundHashFormProps): ReactElement {
  const [typed, setTyped] = useState('');
  const [mistake, setMistake] = useState<string>();

  const save = (): void => {
    const txHash = typed.trim();
    if (isTransactionHash(txHash, family)) onSave(txHash);
    else setMistake('This is not a transaction hash of this network. Copy it from your wallet.');
  };

  return (
    <div className="zk-inline-form">
      <TextField
        label="Transaction hash of the refund"
        kind="id"
        value={typed}
        onChange={(next) => {
          setTyped(next);
          setMistake(undefined);
        }}
        {...(mistake === undefined ? {} : { error: mistake })}
      />
      <Button busy={busy} disabled={typed.trim() === ''} onClick={save}>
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
