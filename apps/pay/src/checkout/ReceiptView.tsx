import { formatLocalTime } from '@zkpay/i18n';
import type { Payment } from '@zkpay/sdk';
import { AssetMark } from '@zkpay/ui/brand/asset-mark';
import { ChainMark } from '@zkpay/ui/brand/chain-mark';
import { ZkpayLogo } from '@zkpay/ui/brand/logo';
import { Button } from '@zkpay/ui/components/button';
import { Card, CardContent, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { CopyButton } from '@zkpay/ui/components/copy-button';
import { CopyValue } from '@zkpay/ui/components/copy-value';
import { Fact, FactList } from '@zkpay/ui/components/fact-list';
import { RECOVER_CLI } from '@zkpay/ui/lib/sdk-release';
import { ArrowLeftIcon, PrinterIcon } from 'lucide-react';
import { DownloadButton } from '../components/DownloadButton.tsx';
import { Money } from '../components/Money.tsx';
import { shortenAddress } from '../components/TransactionLink.tsx';
import { Transactions } from '../components/Transactions.tsx';
import { useCheckoutLink } from '../environment.ts';
import { useLanguage } from '../language.tsx';
import { formatMoney } from '../money.ts';
import type { VerifiedPayment } from '../pipeline.ts';
import type { ShopExit } from './shop-exit.ts';
import { ShopExitButton } from './ShopExitButton.tsx';
import { sortTransfersNewestFirst } from './TransferActivity.tsx';

interface ReceiptViewProps {
  readonly payment: VerifiedPayment;
  readonly live: Payment;
  readonly received: bigint;
  readonly exit: ShopExit | undefined;
  readonly onBack: () => void;
}

export default function ReceiptView({ payment, live, received, exit, onBack }: ReceiptViewProps) {
  const language = useLanguage();
  const { locale, text } = language;
  const { receipt } = text;
  const receiptLink = useCheckoutLink(payment.id, { view: 'receipt' });

  const transfers = sortTransfersNewestFirst(live.transfers);
  const confirmed = transfers.filter((tx) => tx.status === 'confirmed');
  const swept = live.settlements.filter((s) => s.kind === 'swept');
  const paidAtMs = Math.max(...confirmed.map((tx) => Date.parse(tx.block_time)));
  const paidAtDate = Number.isFinite(paidAtMs) ? new Date(paidAtMs) : undefined;
  const recipientAddress = payment.destination;

  const receiptFile = (): string => {
    const facts = {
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
      verify_command: `${RECOVER_CLI} show ${payment.id}`,
    };
    return JSON.stringify(facts, null, 2);
  };

  return (
    <div className="flex flex-col gap-4" data-receipt-view="true">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Button variant="ghost" size="sm" className="-ms-3" onClick={onBack}>
          <ArrowLeftIcon className="rtl:rotate-180" />
          {receipt.backToPayment}
        </Button>
        {exit === undefined ? null : <ShopExitButton exit={exit} />}
      </div>

      <Card data-receipt-card="true" className="gap-0 overflow-hidden rounded-3xl py-0 shadow-stage print:rounded-none print:border print:shadow-none">
        <CardHeader className="border-b bg-muted/25 px-5 py-6 sm:px-8 print:bg-transparent">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex flex-col gap-2">
              <ZkpayLogo className="hidden h-5 w-auto text-foreground print:block" />
              <CardTitle render={<h1 />} className="text-2xl tracking-tight">
                {receipt.title}
              </CardTitle>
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
            <Transactions
              name={confirmed.length > 1 ? receipt.payments : receipt.payment}
              transactions={confirmed}
            />
            <Transactions name={receipt.forward} transactions={swept} />
            <Fact name={receipt.recordId}>
              <CopyValue long>{payment.id}</CopyValue>
            </Fact>
          </FactList>
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-2 print:hidden">
        <Button
          variant="outline"
          onClick={() => {
            window.print();
          }}
        >
          <PrinterIcon />
          {receipt.printPdf}
        </Button>
        <CopyButton value={receiptLink} label={receipt.copyLink} />
        <DownloadButton
          variant="outline"
          label={receipt.downloadJson}
          fileName={`zkpay-receipt-${payment.paymentRef}`}
          fileType="json"
          content={receiptFile}
        />
      </div>
    </div>
  );
}
