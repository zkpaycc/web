import { formatLocalTime } from '@zkpay/i18n';
import { Badge } from '@zkpay/ui/components/badge';
import { Button, buttonVariants } from '@zkpay/ui/components/button';
import { Card, CardContent } from '@zkpay/ui/components/card';
import { CopyButton } from '@zkpay/ui/components/copy-button';
import { CopyValue } from '@zkpay/ui/components/copy-value';
import { Fact, FactList } from '@zkpay/ui/components/fact-list';
import { ExternalLink, Link } from '@zkpay/ui/components/link';
import { Skeleton } from '@zkpay/ui/components/skeleton';
import { isPaymentStatus, statusLook } from '@zkpay/ui/lib/payment-status';
import { AddressBlock, AddressPlaceholder } from '@zkpay/ui/payment/address-block';
import type { Ref } from 'react';
import { Note, addressLength } from '../../components/AddressNotes.tsx';
import { ContractVerified } from '../../components/ContractVerified.tsx';
import { Money } from '../../components/Money.tsx';
import { UncheckedAddress, type AddressGate } from '../../components/UncheckedAddress.tsx';
import { usePayEnvironment } from '../../environment.ts';
import { useLanguage, useText } from '../../language.tsx';
import type { PaymentProgress } from '../../payment-progress.ts';
import { sumOf, type PaymentTerms, type VerifiedPayment } from '../../pipeline.ts';
import { readPriceHold } from '../../price-hold.ts';
import { addressUrl } from '../../registry.ts';
import { RecordHeading } from './RecordHeading.tsx';

export interface CheckedRecord extends AddressGate {
  readonly payment: VerifiedPayment;
  readonly progress: PaymentProgress;
  readonly summary: string;
  readonly isAddressHidden: boolean;
}

interface RecordSummaryProps {
  readonly terms: PaymentTerms;
  readonly checked: CheckedRecord | undefined;
  readonly addressRef: Ref<HTMLDivElement>;
}

function BalanceForms({ payment: { balances, coin } }: { readonly payment: VerifiedPayment }) {
  const names: Readonly<Record<string, string>> = useText().record.balanceForms;
  const forms = balances.filter(({ form }) => form !== undefined);
  if (forms.length === 0) return null;
  return (
    <ul className="text-muted-foreground">
      {forms.map(({ amount, form = '' }) => (
        <li key={form} data-balance-form={form}>
          {names[form] ?? form}: <Money amount={amount} coin={coin} />
        </li>
      ))}
    </ul>
  );
}

function BalanceNow({ payment }: { readonly payment: VerifiedPayment }) {
  const { record: text } = useText();
  const { balances, coin, display, rpcDegraded } = payment;
  if (rpcDegraded && balances.length === 0) return text.noAnswer(display.networkName);
  return (
    <>
      <Money amount={sumOf(balances)} coin={coin} className="font-medium" />
      <BalanceForms payment={payment} />
      <span className="block text-muted-foreground">{text.balanceHint}</span>
    </>
  );
}

function Source({ payment: { activeRpcUrl, display }, retry }: Pick<CheckedRecord, 'payment' | 'retry'>) {
  const { record: text, warnings } = useText();
  const { changeSource } = usePayEnvironment();
  return (
    <span className="flex flex-wrap items-center gap-x-3">
      {activeRpcUrl === undefined ? text.noSource : <CopyValue>{new URL(activeRpcUrl).host}</CopyValue>}
      <Button
        variant="link"
        size="sm"
        className="-my-2 px-0"
        busy={retry.isRunning}
        onClick={() => {
          changeSource(display.caip2);
        }}
      >
        {warnings.changeSource}
      </Button>
    </span>
  );
}

function PriceHold({ terms: { decoded } }: { readonly terms: PaymentTerms }) {
  const { locale, text } = useLanguage();
  const { quoteExpiry } = decoded.terms;
  const until = quoteExpiry === undefined ? undefined : readPriceHold(quoteExpiry).until;
  return until === undefined ? null : <Fact name={text.record.priceHold}>{formatLocalTime(until, locale)}</Fact>;
}

function Addresses({ terms, checked, addressRef }: RecordSummaryProps) {
  const { address: text, details, lookup } = useText();
  const { caseSensitive, decoded, destination, display } = terms;
  const { networkName } = display;
  const payment = checked?.payment;
  const url = payment && addressUrl(display.caip2, payment.deposit.address);
  return (
    <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2">
      <div data-testid="explorer-record-payment-address" data-source="local" className="flex flex-col gap-3">
        {payment === undefined ? (
          <AddressPlaceholder network={networkName} characters={addressLength(decoded)} />
        ) : (
          <UncheckedAddress payment={payment} gate={checked?.isAddressHidden === true ? checked : undefined} />
        )}
        {payment === undefined || checked?.isAddressHidden === true ? null : (
          <AddressBlock
            ref={addressRef}
            address={payment.deposit.address}
            network={networkName}
            caseSensitive={caseSensitive}
            copyable={checked?.progress.controls !== 'none'}
          >
            {payment.crossCheck.kind === 'computed_here' ? <Note>{text.computedHere}</Note> : null}
            {url === undefined ? null : (
              <p className="text-sm">
                <ExternalLink standalone href={url}>
                  {lookup.openExplorer}
                </ExternalLink>
              </p>
            )}
          </AddressBlock>
        )}
      </div>
      <div data-testid="explorer-record-bound-destination" data-source="local">
        <AddressBlock
          label={details.recipient}
          address={destination}
          network={networkName}
          caseSensitive={caseSensitive}
          copyable={false}
        >
          <p className="text-sm font-medium text-warning">{details.doNotSend}</p>
        </AddressBlock>
      </div>
    </div>
  );
}

function StatusBadge({ status }: { readonly status: string }) {
  const { status: text } = useText();
  const { variant, Icon } = statusLook(status);
  return (
    <Badge data-source="api" variant={variant}>
      <Icon />
      {isPaymentStatus(status) ? text.names[status] : status}
    </Badge>
  );
}

export function RecordSummary({ terms, checked, addressRef }: RecordSummaryProps) {
  const { record: text } = useText();
  const { href } = usePayEnvironment();
  const payment = checked?.payment;
  const isFromZkpay = checked?.progress.source === 'zkpay';
  return (
    <Card data-testid="explorer-record-summary" data-source="local">
      <CardContent className="gap-6">
        <div className="@container flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <RecordHeading terms={terms}>
            {isFromZkpay ? <StatusBadge status={checked.progress.status} /> : null}
          </RecordHeading>
          <div className="flex shrink-0 flex-wrap gap-2">
            {checked === undefined ? null : <CopyButton value={checked.summary} label={text.copySummary} />}
            <Link href={href(`/x/${terms.id}`, { view: 'export' })} className={buttonVariants({ variant: 'outline' })}>
              {text.export}
            </Link>
          </div>
        </div>
        <FactList data-testid="explorer-record-balances" data-source="local" className="border-t pt-6">
          {isFromZkpay ? (
            <Fact name={text.received}>
              <Money
                amount={checked.progress.received}
                coin={terms.coin}
                data-source="api"
                className="font-medium"
              />
            </Fact>
          ) : null}
          <Fact name={text.atAddress}>
            {payment === undefined ? <Skeleton className="h-5 w-32" /> : <BalanceNow payment={payment} />}
          </Fact>
          {checked === undefined ? null : (
            <Fact name={text.readFrom}>
              <Source payment={checked.payment} retry={checked.retry} />
            </Fact>
          )}
          <PriceHold terms={terms} />
        </FactList>
        <Addresses terms={terms} checked={checked} addressRef={addressRef} />
        {payment === undefined ? null : <ContractVerified />}
      </CardContent>
    </Card>
  );
}
