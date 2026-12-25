import { Button } from '@zkpay/ui';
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

/** What the merchant decides about a payment that didn't go as asked. A refund has its own panel. */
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
  if (resolution === 'refunded') return null;
  if (resolution === null && payment.exceptions.length === 0) return null;
  return (
    <div className="zk-stack zk-stack--xs">
      {resolution === null ? (
        <div className="zk-row">
          <Button
            busy={decide.busy}
            onClick={() => {
              decide.run('marked_paid');
            }}
          >
            Accept as paid
          </Button>
          <Button
            variant="quiet"
            disabled={decide.busy}
            onClick={() => {
              decide.run('ignored');
            }}
          >
            Dismiss
          </Button>
        </div>
      ) : (
        <div className="zk-row">
          <span>{resolutionLabel(resolution)}</span>
          <Button
            variant="quiet"
            busy={decide.busy}
            onClick={() => {
              decide.run(null);
            }}
          >
            Undo
          </Button>
        </div>
      )}
      <ErrorNotice message={decide.error} />
    </div>
  );
}
