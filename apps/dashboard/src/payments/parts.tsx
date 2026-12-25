import { Icon, NetworkBadge, stateTone } from '@zkpay/ui';
import type { ReactElement } from 'react';
import type { Payment } from '../api/types.ts';
import { useAccount } from '../account/account.ts';
import { shortAddress } from '../accounts.ts';
import { Amount, Code } from '../components/values.tsx';
import { useConfig } from '../config.ts';
import { isSameAddress } from '../families.ts';
import type { PaymentCheck } from './payment-id.ts';
import { findNetwork } from './registry.ts';
import { wordsForPayment } from './wording.ts';

export function StatusBadge({ payment }: { readonly payment: Payment }): ReactElement {
  const { tone, icon } = stateTone(payment.status);
  return (
    <span className={`zk-badge${tone === 'neutral' ? '' : ` zk-badge--${tone}`}`}>
      <Icon name={icon} className="zk-icon--sm" /> {wordsForPayment(payment).label}
    </span>
  );
}

/** What was asked for. */
export function AskedAmount({ payment }: { readonly payment: Payment }): ReactElement {
  const { amount, asset } = payment;
  return amount === null ? <>Any amount</> : <Amount asset={asset} amount={amount} />;
}

export function Network({ id }: { readonly id: string }): ReactElement {
  const { registry } = useConfig();
  const network = findNetwork(registry, id);
  return <NetworkBadge networkName={network?.name ?? id} testnet={network?.testnet ?? false} />;
}

export function DestinationFlag({ check }: { readonly check: PaymentCheck }): ReactElement {
  return check.status === 'mine' ? (
    <span>Matches your pinned list</span>
  ) : (
    <span className="zk-field__error">{check.reason}</span>
  );
}

/** Anyone can forward a payment, so the wallet that did it is shown instead of a guess who it was. */
export function ForwardedBy({
  network,
  wallet,
}: {
  readonly network: string;
  readonly wallet: string | null;
}): ReactElement {
  const { family, address } = useAccount().session;
  if (wallet === null) return <>Unknown</>;
  const isYou = network.startsWith(`${family}:`) && isSameAddress(family, wallet, address);
  return isYou ? <>You</> : <Code>{shortAddress(wallet)}</Code>;
}
