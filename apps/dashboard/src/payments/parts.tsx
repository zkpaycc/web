import { Badge } from '@zkpay/ui/components/badge';
import { statusLook } from '@zkpay/ui/lib/payment-status';
import { NetworkBadge } from '@zkpay/ui/payment/network-badge';
import { CircleCheckIcon, ShieldAlertIcon } from 'lucide-react';
import type { ReactElement } from 'react';
import type { Payment } from '../api/types.ts';
import { Amount } from '../components/values.tsx';
import { useConfig } from '../config.ts';
import type { PaymentCheck } from './payment-id.ts';
import { findNetwork } from './registry.ts';
import { wordsForPayment } from './wording.ts';

export function StatusBadge({ payment }: { readonly payment: Payment }): ReactElement {
  const { variant, Icon } = statusLook(payment.status);
  return (
    <Badge variant={variant}>
      <Icon />
      <span>{wordsForPayment(payment).label}</span>
    </Badge>
  );
}

export function AskedAmount({ payment }: { readonly payment: Payment }): ReactElement {
  const { amount, asset } = payment;
  return amount === null ? (
    <span className="text-muted-foreground">Any amount</span>
  ) : (
    <Amount asset={asset} amount={amount} />
  );
}

export function Network({ id }: { readonly id: string }): ReactElement {
  const { registry } = useConfig();
  const network = findNetwork(registry, id);
  return <NetworkBadge name={network?.name ?? id} testnet={network?.testnet ?? false} />;
}

export function DestinationFlag({ check }: { readonly check: PaymentCheck }): ReactElement {
  return check.status === 'mine' ? (
    <span className="inline-flex items-center gap-1.5 text-sm text-success">
      <CircleCheckIcon className="size-4 shrink-0" />
      <span>Matches your pinned list</span>
    </span>
  ) : (
    <Badge variant="destructive">
      <ShieldAlertIcon />
      <span>{check.reason}</span>
    </Badge>
  );
}
