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
import { CopyIcon } from 'lucide-react';
import type { Ref } from 'react';
import { Note, addressLength } from '../../components/AddressNotes.tsx';
import { ContractStatus } from '../../components/ContractStatus.tsx';
import { Money } from '../../components/Money.tsx';
import { UncheckedAddress, type AddressGate } from '../../components/UncheckedAddress.tsx';
import { usePayEnvironment } from '../../environment.ts';
import { useLanguage, useText } from '../../language.tsx';
import type { PaymentProgress } from '../../payment-progress.ts';
import { isComputedHere, sumOf, type PaymentTerms, type VerifiedPayment } from '../../pipeline.ts';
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

function BalanceNow({ payment }: { readonly payment: VerifiedPayment | undefined }) {
  const { record: text } = useText();
  if (payment?.rpcDegraded === true && payment.balances.length === 0) {
    return text.noAnswer(payment.display.networkName);
  }
  return (
    <>
      {payment === undefined ? (
        <Skeleton className="h-lh w-32" />
      ) : (
        <>
          <Money amount={sumOf(payment.balances)} coin={payment.coin} className="font-medium" />
          <BalanceForms payment={payment} />
        </>
      )}
      <span className="block text-muted-foreground">{text.balanceHint}</span>
    </>
  );
}

function SourceHost({ payment }: { readonly payment: VerifiedPayment | undefined }) {
  const { record: text } = useText();
  if (payment === undefined) return <Skeleton className="h-lh w-36" />;
  const { activeRpcUrl } = payment;
  return activeRpcUrl === undefined ? text.noSource : <CopyValue>{new URL(activeRpcUrl).host}</CopyValue>;
}

function Source({ terms: { display }, checked }: Pick<RecordSummaryProps, 'terms' | 'checked'>) {
  const { warnings: text } = useText();
  const { changeSource } = usePayEnvironment();
  return (
    <span className="flex flex-col items-start">
      <SourceHost payment={checked?.payment} />
      <Button
        variant="link"
        size="sm"
        className="-my-2 px-0 text-start"
        busy={checked?.retry.isRunning === true}
        onClick={() => {
          changeSource(display.caip2);
        }}
      >
        {text.changeSource}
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

function BlockExplorerLink({ payment }: { readonly payment: VerifiedPayment | undefined }) {
  const { lookup: text } = useText();
  if (payment === undefined) return <Skeleton className="h-lh w-48 text-sm" />;
  const url = addressUrl(payment.display.caip2, payment.deposit.address);
  if (url === undefined) return null;
  return (
    <p className="text-sm">
      <ExternalLink standalone href={url}>
        {text.openExplorer}
      </ExternalLink>
    </p>
  );
}

function PaymentAddress({ terms, checked, addressRef }: RecordSummaryProps) {
  const { address: text } = useText();
  const { caseSensitive, decoded, display } = terms;
  if (checked?.isAddressHidden === true) return <UncheckedAddress payment={checked.payment} gate={checked} />;
  return (
    <div className="flex flex-col gap-2">
      {checked === undefined ? (
        <AddressPlaceholder network={display.networkName} characters={addressLength(decoded)} />
      ) : (
        <>
          <UncheckedAddress payment={checked.payment} />
          <AddressBlock
            ref={addressRef}
            address={checked.payment.deposit.address}
            network={display.networkName}
            caseSensitive={caseSensitive}
            copyable={checked.progress.controls !== 'none'}
          />
        </>
      )}
      {isComputedHere(terms, checked?.payment, null) ? <Note>{text.computedHere}</Note> : null}
      <BlockExplorerLink payment={checked?.payment} />
    </div>
  );
}

function Addresses(props: RecordSummaryProps) {
  const { details } = useText();
  const { caseSensitive, destination, display } = props.terms;
  return (
    <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2">
      <div data-testid="explorer-record-payment-address" data-source="local">
        <PaymentAddress {...props} />
      </div>
      <div data-testid="explorer-record-bound-destination" data-source="local">
        <AddressBlock
          label={details.recipient}
          address={destination}
          network={display.networkName}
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
  const isFromZkpay = checked?.progress.source === 'zkpay';
  return (
    <Card data-testid="explorer-record-summary" data-source="local">
      <CardContent className="gap-6">
        <div className="@container flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <RecordHeading terms={terms}>
            {isFromZkpay ? <StatusBadge status={checked.progress.status} /> : null}
          </RecordHeading>
          <div className="flex shrink-0 flex-wrap gap-2">
            {checked === undefined ? (
              <Button variant="outline" disabled>
                <CopyIcon /> {text.copySummary}
              </Button>
            ) : (
              <CopyButton value={checked.summary} label={text.copySummary} />
            )}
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
            <BalanceNow payment={checked?.payment} />
          </Fact>
          <Fact name={text.readFrom}>
            <Source terms={terms} checked={checked} />
          </Fact>
          <PriceHold terms={terms} />
        </FactList>
        <Addresses terms={terms} checked={checked} addressRef={addressRef} />
        <ContractStatus isVerified={checked !== undefined} />
      </CardContent>
    </Card>
  );
}
