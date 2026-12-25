import { cn } from 'cn';
import type { ComponentProps } from 'react';
import { ChainMark } from '@zkpay/ui/brand/chain-mark';
import { Badge } from '@zkpay/ui/components/badge';
import { useUiStrings } from '@zkpay/ui/components/ui-provider';

interface NetworkBadgeProps extends ComponentProps<'span'> {
  readonly name: string;
  readonly testnet?: boolean;
}

function NetworkBadge({ name, testnet = false, className, ...props }: NetworkBadgeProps) {
  const strings = useUiStrings();
  return (
    <span
      data-slot="network-badge"
      className={cn('inline-flex max-w-full flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium', className)}
      {...props}
    >
      <ChainMark network={name} className="size-5" />
      <span>{name}</span>
      {testnet ? <Badge variant="warning">{strings.testnet}</Badge> : null}
    </span>
  );
}

export { NetworkBadge };
