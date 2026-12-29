import { formatLocalTime } from '@zkpay/i18n';
import { CopyValue } from '@zkpay/ui/components/copy-value';
import { ExternalLink, TEXT_LINK_CLASSES } from '@zkpay/ui/components/link';
import { cn } from 'cn';
import type { ReactElement } from 'react';
import { shortAddress } from '../accounts.ts';
import { useConfig } from '../config.ts';
import { describeAmount } from '../payments/amounts.ts';
import { explorerHref } from '../payments/registry.ts';

export interface AmountProps {
  /** A CAIP-19 id. */
  readonly asset: string;
  /** In the smallest unit. */
  readonly amount: string;
  readonly className?: string;
}

export function Amount({ asset, amount, className }: AmountProps): ReactElement {
  const { registry } = useConfig();
  return (
    <bdi dir="ltr" className={cn('whitespace-nowrap tabular-nums', className)}>
      {describeAmount(registry, asset, BigInt(amount))}
    </bdi>
  );
}

export function Time({ at }: { readonly at: string }): ReactElement {
  return (
    <time dateTime={at} className="whitespace-nowrap tabular-nums">
      {formatLocalTime(new Date(at), 'en')}
    </time>
  );
}

export function Code({
  children,
  long = false,
  className,
}: {
  readonly children: string;
  readonly long?: boolean;
  readonly className?: string;
}): ReactElement {
  return (
    <CopyValue long={long} className={className}>
      {children}
    </CopyValue>
  );
}

export interface TransactionLinkProps {
  readonly network: string;
  readonly hash: string;
}

export function TransactionLink({ network, hash }: TransactionLinkProps): ReactElement {
  const { registry } = useConfig();
  const href = explorerHref(registry, network, 'tx', hash);
  const label = shortAddress(hash);
  if (href === undefined) {
    return (
      <span title={hash}>
        <Code>{label}</Code>
      </span>
    );
  }
  return (
    <ExternalLink
      href={href}
      title={hash}
      className={cn(TEXT_LINK_CLASSES, 'inline-flex min-h-11 items-center whitespace-nowrap')}
    >
      <Code>{label}</Code>
    </ExternalLink>
  );
}
