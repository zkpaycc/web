import { Badge } from '@zkpay/ui/components/badge';
import { Button } from '@zkpay/ui/components/button';
import { CheckIcon, RotateCcwIcon } from 'lucide-react';
import type { ReactElement } from 'react';
import { useAccount } from '../account/account.ts';
import type { Payment } from '../api/types.ts';
import { ErrorNotice } from '../components/ErrorNotice.tsx';
import { useAction } from '../hooks/use-action.ts';
import { resolutionLabel } from './wording.ts';

export interface ResolutionActionsProps {
  readonly payment: Payment;
  readonly onSaved: (payment: Payment) => Promise<void> | void;
}

export function ResolutionActions({
  payment,
  onSaved,
}: ResolutionActionsProps): ReactElement | null {
  const { client } = useAccount();
  const resolution = payment.owner?.resolution ?? null;
  const decide = useAction(async (next: 'marked_paid' | 'ignored' | null) => {
    await onSaved(
      await client.post('/v2/payments/{id}/resolution', {
        path: { id: payment.id },
        body: { resolution: next },
      }),
    );
  });
  if (resolution === null && payment.exceptions.length === 0 && payment.amount_status !== 'partial') {
    return null;
  }
  return (
    <div className="flex flex-col gap-2">
      {resolution === null ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            busy={decide.busy}
            onClick={() => {
              decide.run('marked_paid');
            }}
          >
            <CheckIcon />
            Accept as paid
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={decide.busy}
            onClick={() => {
              decide.run('ignored');
            }}
          >
            Dismiss
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="success">{resolutionLabel(resolution)}</Badge>
          <Button
            variant="ghost"
            size="sm"
            busy={decide.busy}
            onClick={() => {
              decide.run(null);
            }}
          >
            <RotateCcwIcon />
            Undo
          </Button>
        </div>
      )}
      <ErrorNotice message={decide.error} />
    </div>
  );
}
