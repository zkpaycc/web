import type { ComponentProps } from 'react';
import { Badge } from '@zkpay/ui/components/badge';

const LOOKS: Readonly<Record<string, ComponentProps<typeof Badge>['variant']>> = {
  GET: 'info',
  POST: 'success',
  PATCH: 'warning',
  PUT: 'warning',
  DELETE: 'destructive',
};

export function MethodBadge({ method, className }: { readonly method: string; readonly className?: string }) {
  return (
    <Badge variant={LOOKS[method] ?? 'default'} className={className}>
      {method}
    </Badge>
  );
}
