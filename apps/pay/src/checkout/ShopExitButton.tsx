import { Button, buttonVariants } from '@zkpay/ui/components/button';
import { cn } from 'cn';
import { ArrowLeftIcon } from 'lucide-react';
import type { ComponentProps } from 'react';
import { useText } from '../language.tsx';
import type { ShopExit } from './shop-exit.ts';

interface ShopExitButtonProps {
  readonly exit: ShopExit;
  readonly look?: Pick<ComponentProps<typeof Button>, 'variant' | 'size'>;
  readonly className?: string | undefined;
}

export function ShopExitButton({ exit: { host, isDone, url, leave }, look = {}, className }: ShopExitButtonProps) {
  const { receipt, fastReturn } = useText();
  const label = (
    <>
      {isDone ? null : <ArrowLeftIcon className="rtl:rotate-180" />}
      {isDone ? receipt.returnTo(host) : fastReturn.backTo(host)}
    </>
  );
  return url === undefined ? (
    <Button {...look} className={className} onClick={leave}>
      {label}
    </Button>
  ) : (
    <a href={url} className={cn(buttonVariants(look), className)}>
      {label}
    </a>
  );
}

export function ShopBar({ exit }: Pick<ShopExitButtonProps, 'exit'>) {
  return (
    <div className="flex items-center border-b bg-muted/25 px-5 py-2.5 sm:px-8">
      <ShopExitButton exit={exit} look={{ variant: 'ghost', size: 'sm' }} className="-ms-3" />
    </div>
  );
}
