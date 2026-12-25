import { Button } from '@zkpay/ui';
import type { ReactElement } from 'react';

export interface UnsupportedOrderScreenProps {
  readonly onOpenExplorer: () => void;
}

export function UnsupportedOrderScreen({ onOpenExplorer }: UnsupportedOrderScreenProps): ReactElement {
  return (
    <section className="zk-card zk-card--elevated zk-stack">
      <h1>Order links are no longer supported</h1>
      <p>Ask the seller for a new payment link. Opening this page did not send anything.</p>
      <p className="zk-field__hint">
        Already paid? If the link contains ids that start with zkpay1, paste one of them into the
        explorer to see that payment.
      </p>
      <div>
        <Button variant="secondary" onClick={onOpenExplorer}>
          Open the explorer
        </Button>
      </div>
    </section>
  );
}
