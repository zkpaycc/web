import { formatLocalTime } from '@zkpay/i18n';
import type { Payment } from '@zkpay/sdk';
import { AssetMark } from '@zkpay/ui/brand/asset-mark';
import { ChainMark } from '@zkpay/ui/brand/chain-mark';
import { ZkpayLogo } from '@zkpay/ui/brand/logo';
import { Button } from '@zkpay/ui/components/button';
import { Card, CardContent, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { CopyValue } from '@zkpay/ui/components/copy-value';
import { Fact, FactList } from '@zkpay/ui/components/fact-list';
import { RECOVER_CLI } from '@zkpay/ui/lib/sdk-release';
import { ArrowLeftIcon, DownloadIcon, PrinterIcon } from 'lucide-react';
import { Money } from '../components/Money.tsx';
import { shortenAddress, TransactionLink } from '../components/TransactionLink.tsx';
import { useLanguage } from '../language.tsx';
import { formatMoney } from '../money.ts';
import type { VerifiedPayment } from '../pipeline.ts';
import { sortTransfersNewestFirst } from './TransferActivity.tsx';

interface ReceiptViewProps {
  readonly payment: VerifiedPayment;
  readonly live: Payment | null;
  readonly received: bigint;
  readonly onBack: () => void;
}

function downloadJson(filename: string, payload: unknown): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export default function ReceiptView({ payment, live, received, onBack }: ReceiptViewProps) {
  const language = useLanguage();
  const { locale, text } = language;
  const { receipt } = text;

  const transfers = live === null ? [] : sortTransfersNewestFirst(live.transfers);
  const confirmed = transfers.filter((tx) => tx.status === 'confirmed');
  const swept = live === null ? [] : live.settlements.filter((s) => s.kind === 'swept');
  const paidAtMs =
    confirmed.length > 0
      ? Math.max(...confirmed.map((tx) => Date.parse(tx.block_time)))
      : Number.NaN;
  const paidAtDate = Number.isFinite(paidAtMs) ? new Date(paidAtMs) : undefined;
  const recipientAddress = payment.destination;
  const verifyCommand = `${RECOVER_CLI} show ${payment.id}`;

  const handleDownload = (): void => {
    downloadJson(`zkpay-receipt-${payment.paymentRef}.json`, {
      payment_id: payment.id,
      payment_ref: payment.paymentRef,
      network: payment.display.caip2,
      network_name: payment.display.networkName,
      asset: payment.coin.symbol,
      amount_smallest_units: received.toString(),
      amount_display: formatMoney(received, payment.coin, language),
      deposit_address: payment.deposit.address,
      recipient_address: recipientAddress,
      confirmed_at_utc: paidAtDate?.toISOString() ?? null,
      transfers: confirmed.map((tx) => ({
        tx_hash: tx.tx_hash,
        network: tx.network,
        amount: tx.amount,
        block_time: tx.block_time,
      })),
      settlements: swept.map((s) => ({
        tx_hash: s.tx_hash,
        network: s.network,
        merchant_amount: s.merchant_amount,
        fee_amount: s.fee_amount,
      })),
      verify_command: verifyCommand,
    });
  };

  return (
    <div className="flex flex-col gap-4" data-receipt-view="true">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Button type="button" variant="ghost" size="sm" onClick={onBack}>
          <ArrowLeftIcon />
          {receipt.backToPayment}
        </Button>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={handleDownload}>
            <DownloadIcon />
            {receipt.downloadJson}
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              window.print();
            }}
          >
            <PrinterIcon />
            {receipt.printPdf}
          </Button>
        </div>
      </div>

      <Card data-receipt-card="true" className="overflow-hidden rounded-3xl py-0 shadow-stage print:rounded-none print:border print:shadow-none">
        <CardHeader className="border-b bg-muted/25 px-5 py-6 sm:px-8 print:bg-transparent">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex flex-col gap-2">
              <ZkpayLogo className="h-5 w-auto text-foreground" />
              <CardTitle className="text-2xl tracking-tight">{receipt.title}</CardTitle>
            </div>
            <div className="text-start sm:text-end">
              <p className="text-xs text-muted-foreground">{receipt.ref}</p>
              <p className="font-mono text-sm font-medium">
                <CopyValue>{payment.paymentRef}</CopyValue>
              </p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <span aria-hidden="true" className="flex shrink-0 items-center gap-1.5 print:hidden">
              <AssetMark symbol={payment.coin.symbol} className="size-7" />
              <ChainMark network={payment.display.networkName} className="size-7" />
            </span>
            <div>
              <p className="text-3xl font-semibold tracking-tight tabular-nums">
                <Money amount={received} coin={payment.coin} />
              </p>
              <p className="text-sm text-muted-foreground">{payment.display.networkName}</p>
            </div>
          </div>
        </CardHeader>

        <CardContent className="px-5 py-6 sm:px-8">
          <FactList>
            {paidAtDate === undefined ? null : (
              <>
                <Fact name={receipt.time}>{formatLocalTime(paidAtDate, locale)}</Fact>
                <Fact name={receipt.timeUtc}>{paidAtDate.toISOString()}</Fact>
              </>
            )}
            <Fact name={receipt.depositAddress}>
              <CopyValue>{shortenAddress(payment.deposit.address)}</CopyValue>
              <bdi className="mt-0.5 hidden font-mono text-xs break-all print:block">
                {payment.deposit.address}
              </bdi>
            </Fact>
            <Fact name={receipt.recipientAddress}>
              <CopyValue>{shortenAddress(recipientAddress)}</CopyValue>
              <bdi className="mt-0.5 hidden font-mono text-xs break-all print:block">
                {recipientAddress}
              </bdi>
            </Fact>
            {confirmed.length > 0 ? (
              <Fact name={confirmed.length > 1 ? receipt.payments : receipt.payment}>
                <span className="flex flex-wrap gap-x-4 gap-y-1">
                  {confirmed.map((tx) => (
                    <TransactionLink key={`${tx.tx_hash}-${tx.source}`} caip2={tx.network} hash={tx.tx_hash} />
                  ))}
                </span>
              </Fact>
            ) : null}
            {swept.length > 0 ? (
              <Fact name={receipt.forward}>
                <span className="flex flex-wrap gap-x-4 gap-y-1">
                  {swept.map((s) => (
                    <TransactionLink key={s.tx_hash} caip2={s.network} hash={s.tx_hash} />
                  ))}
                </span>
              </Fact>
            ) : null}
            <Fact name={receipt.recordId}>
              <CopyValue>{payment.id}</CopyValue>
            </Fact>
            <Fact name={receipt.verifyYourself}>
              <CopyValue className="text-xs">{verifyCommand}</CopyValue>
            </Fact>
          </FactList>
        </CardContent>
      </Card>
    </div>
  );
}
