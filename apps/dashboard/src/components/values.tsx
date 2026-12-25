import { formatLocalTime } from '@zkpay/i18n';
import { Link } from '@zkpay/ui';
import type { ReactElement } from 'react';
import { useConfig } from '../config.ts';
import { describeAmount } from '../payments/amounts.ts';
import { explorerHref } from '../payments/registry.ts';

export interface AmountProps {
  /** A CAIP-19 id. */
  readonly asset: string;
  /** In the smallest unit. */
  readonly amount: string;
}

export function Amount({ asset, amount }: AmountProps): ReactElement {
  const { registry } = useConfig();
  return <bdi dir="ltr">{describeAmount(registry, asset, BigInt(amount))}</bdi>;
}

export function Time({ at }: { readonly at: string }): ReactElement {
  return <time dateTime={at}>{formatLocalTime(new Date(at), 'en')}</time>;
}

/** An address, a hash or a key that has to be read letter by letter. */
export function Code({ children }: { readonly children: string }): ReactElement {
  return (
    <bdi dir="ltr" translate="no" className="zk-mono">
      {children}
    </bdi>
  );
}

export interface TransactionLinkProps {
  readonly network: string;
  readonly hash: string;
}

export function TransactionLink({ network, hash }: TransactionLinkProps): ReactElement {
  const { registry } = useConfig();
  const href = explorerHref(registry, network, 'tx', hash);
  if (href === undefined) return <Code>{hash}</Code>;
  return (
    <Link href={href} external>
      <Code>{hash}</Code>
    </Link>
  );
}
