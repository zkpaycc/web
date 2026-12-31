import { statusNames } from '@zkpay/i18n';
import { Badge } from '@zkpay/ui/components/badge';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { CopyValue } from '@zkpay/ui/components/copy-value';
import { STANDALONE_LINK_CLASSES } from '@zkpay/ui/components/link';
import { isPaymentStatus, statusLook } from '@zkpay/ui/lib/payment-status';
import { DOCS_URL } from '../links.ts';
import type { PaymentNews } from './use-payment-news.ts';

function StatusBadge({ status }: { readonly status: string }) {
  const { variant, Icon } = statusLook(status);
  return (
    <Badge variant={variant}>
      <Icon aria-hidden="true" />
      {isPaymentStatus(status) ? statusNames[status] : status}
    </Badge>
  );
}

interface ShopViewProps {
  readonly paymentId: string | undefined;
  readonly news: PaymentNews;
  readonly emptyText: string;
}

export function ShopView({ paymentId, news: { payment, items }, emptyText }: ShopViewProps) {
  return (
    <Card className="lg:sticky lg:top-24">
      <CardHeader>
        <CardTitle>What the shop sees</CardTitle>
        <CardDescription>It changes by itself while the payment moves along.</CardDescription>
      </CardHeader>
      <CardContent aria-live="polite">
        {paymentId === undefined ? (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-muted-foreground">{emptyText}</p>
            <ol role="list" className="divide-y border-y text-sm text-muted-foreground">
              <li className="py-2.5">Payment created</li>
              <li className="py-2.5">Transfer seen</li>
              <li className="py-2.5">Transfer confirmed</li>
            </ol>
          </div>
        ) : (
          <>
            <dl className="flex flex-col gap-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <dt className="text-muted-foreground">Status</dt>
                <dd>
                  <StatusBadge status={payment?.status ?? 'waiting'} />
                </dd>
              </div>
              <div className="flex flex-col gap-1">
                <dt className="text-muted-foreground">Payment id</dt>
                <dd>
                  <CopyValue long className="text-xs">
                    {paymentId}
                  </CopyValue>
                </dd>
              </div>
            </dl>
            <ol className="divide-y border-y text-sm">
              {items.map(({ time, text }, index) => (
                <li key={items.length - index} className="flex justify-between gap-4 py-2.5">
                  {text}
                  <time className="shrink-0 text-muted-foreground tabular-nums">{time}</time>
                </li>
              ))}
            </ol>
          </>
        )}
      </CardContent>
      <CardFooter className="border-t text-sm">
        <a className={STANDALONE_LINK_CLASSES} href={`${DOCS_URL}/webhooks`}>
          Get the same news on your server
        </a>
      </CardFooter>
    </Card>
  );
}
