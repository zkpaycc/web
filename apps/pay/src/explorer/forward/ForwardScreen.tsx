import { MIN_SWEEPABLE_AMOUNT, hasSweepableBalance, type Balance } from '@zkpay/core';
import { Alert, AlertDescription } from '@zkpay/ui/components/alert';
import { buttonVariants } from '@zkpay/ui/components/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { CopyButton } from '@zkpay/ui/components/copy-button';
import { CopyValue } from '@zkpay/ui/components/copy-value';
import { Link } from '@zkpay/ui/components/link';
import { Skeleton } from '@zkpay/ui/components/skeleton';
import { focusTarget } from '@zkpay/ui/lib/focus-target';
import { RECOVER_CLI } from '@zkpay/ui/lib/sdk-release';
import { AddressBlock } from '@zkpay/ui/payment/address-block';
import { NetworkBadge } from '@zkpay/ui/payment/network-badge';
import { CircleCheckIcon, ShieldAlertIcon } from 'lucide-react';
import { useRef, useState, type Ref } from 'react';
import { BackLink } from '../../components/BackLink.tsx';
import { Command } from '../../components/Command.tsx';
import { DisclosureCard } from '../../components/DisclosureCard.tsx';
import { Money } from '../../components/Money.tsx';
import { NetworkDown } from '../../components/NetworkDown.tsx';
import { Note } from '../../components/Note.tsx';
import { PageHeading } from '../../components/PageHeading.tsx';
import { SentCard } from '../../components/SentCard.tsx';
import { TransactionLink } from '../../components/TransactionLink.tsx';
import { usePayEnvironment } from '../../environment.ts';
import { useLanguage, usePageTitle, useText } from '../../language.tsx';
import { coinName, nativeCoinOf, type Coin } from '../../money.ts';
import type { PaymentTerms, VerifiedPayment } from '../../pipeline.ts';
import { getRecoverRpcUrl } from '../../rpc.ts';
import { formatCost, useSolanaCosts } from '../../solana-costs.ts';
import type { Retry } from '../../use-verification.ts';
import { useBrowserWallets, type BrowserWallet } from '../../wallets/browser-wallets.ts';
import { createTokenAccount, forwardMoney } from './send-forward.ts';
import { WalletAction } from './WalletAction.tsx';

interface ToolProps {
  readonly payment: VerifiedPayment;
  readonly wallets: readonly BrowserWallet[];
}

interface BalanceBillProps {
  readonly balance: Balance;
  readonly coin: Coin;
}

function BalancePart({
  label,
  amount,
  coin,
}: {
  readonly label?: string | undefined;
  readonly amount: bigint;
  readonly coin: Coin;
}) {
  const { forward: text } = useText();
  return (
    <div className="flex flex-col gap-2 text-sm not-last:border-b not-last:pb-4">
      {label === undefined ? null : <h3 className="font-medium">{label}</h3>}
      <dl className="flex flex-wrap justify-between gap-x-4">
        <dt className="text-muted-foreground">{text.atAddress}</dt>
        <dd className="font-semibold tabular-nums">
          <Money amount={amount} coin={coin} />
        </dd>
      </dl>
      {amount > 0n && amount < MIN_SWEEPABLE_AMOUNT ? <p className="text-warning">{text.tooSmall}</p> : null}
    </div>
  );
}

function BalanceBill({ balance: { amount, parts }, coin }: BalanceBillProps) {
  const formNames: Readonly<Record<string, string>> = useText().record.balanceForms;
  const entries = parts === undefined ? [] : Object.entries(parts);
  if (entries.length === 0) return <BalancePart amount={amount} coin={coin} />;
  return (
    <>
      {entries.map(([key, partAmount]) => (
        <BalancePart key={key} label={formNames[key] ?? key} amount={partAmount} coin={coin} />
      ))}
    </>
  );
}

interface ForwardCardProps extends ToolProps {
  readonly recipientRef: Ref<HTMLDivElement>;
  readonly onSent: (hash: string) => void;
}

function ForwardCard({ payment, wallets, recipientRef, onSent }: ForwardCardProps) {
  const { forward: text } = useText();
  const { balances, caseSensitive, coin, destination, display } = payment;
  const isEmpty = balances.every(({ amount }) => amount === 0n);
  const canForward = hasSweepableBalance(balances);
  return (
    <Card className="rounded-2xl shadow-surface">
      <CardContent className="grid grid-cols-1 items-start gap-6 md:grid-cols-2 md:gap-10">
        <AddressBlock
          ref={recipientRef}
          label={text.recipient}
          address={destination}
          network={display.networkName}
          caseSensitive={caseSensitive}
          copyable={false}
        >
          <Note>{text.recipientHint}</Note>
        </AddressBlock>
        <div className="flex flex-col gap-6">
          <section data-testid="explorer-forward-summary-sheet" data-source="local" className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <h2 className="text-base font-semibold">{text.split}</h2>
              <Note>{text.splitHint}</Note>
            </div>
            {isEmpty ? (
              <p className="text-sm">{text.nothing}</p>
            ) : (
              balances.map((balance) => (
                <BalanceBill key={balance.asset.caip19} balance={balance} coin={coin} />
              ))
            )}
          </section>
          {canForward ? (
            <div data-testid="explorer-forward-asset-actions" data-source="local">
              {wallets.length === 0 ? (
                <Note>{text.noWallet}</Note>
              ) : (
                <WalletAction payment={payment} wallets={wallets} label={text.with} send={forwardMoney} onSent={onSent} />
              )}
            </div>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}

function TokenAccount({ payment, wallets }: ToolProps) {
  const language = useLanguage();
  const { forward: text } = language.text;
  const { tokenAccountRent } = useSolanaCosts(payment) ?? {};
  const panel = useRef<HTMLDivElement>(null);
  const [createdIn, setCreatedIn] = useState<string>();
  if (createdIn !== undefined) {
    return (
      <div ref={panel}>
        <Alert variant="success">
          <CircleCheckIcon />
          <AlertDescription>
            <p>
              {text.accountCreated} <TransactionLink caip2={payment.display.caip2} hash={createdIn} />
            </p>
          </AlertDescription>
        </Alert>
      </div>
    );
  }
  if (tokenAccountRent === undefined || wallets.length === 0) return null;
  return (
    <div ref={panel}>
      <DisclosureCard title={text.account(coinName(payment.coin, language))}>
        <p>{text.accountHint(formatCost(tokenAccountRent, nativeCoinOf(payment.display.caip2), 5, language))}</p>
        <WalletAction
          payment={payment}
          wallets={wallets}
          label={text.createAccount}
          send={createTokenAccount}
          onSent={(hash) => {
            setCreatedIn(hash);
            focusTarget(panel.current);
          }}
        />
      </DisclosureCard>
    </div>
  );
}

function RecoverCommand({ payment: { activeRpcUrl, display, id } }: Pick<ToolProps, 'payment'>) {
  const { forward: text } = useText();
  const rpcUrl = getRecoverRpcUrl(display.caip2, activeRpcUrl);
  const source = rpcUrl === undefined ? '<RPC_URL>' : `'${rpcUrl.replaceAll("'", "'\\''")}'`;
  const command = `${RECOVER_CLI} sweep ${id} --rpc ${source} --key env:SWEEPER_KEY`;
  return (
    <Card data-testid="explorer-forward-recovery-panel" data-source="local" className="rounded-2xl shadow-surface">
      <CardHeader>
        <CardTitle>{text.cli}</CardTitle>
        <CardDescription>{text.cliHint}</CardDescription>
      </CardHeader>
      <CardContent className="items-start">
        <Command className="w-full rounded-xl border bg-muted p-4 text-sm">{command}</Command>
        <CopyButton value={command} label={text.copyCommand} />
      </CardContent>
    </Card>
  );
}

interface ForwardProps extends ForwardCardProps {
  readonly retry: Retry;
}

function Forward({ payment, wallets, recipientRef, onSent, retry }: ForwardProps) {
  const { forward: text } = useText();
  const { balances, display } = payment;
  return (
    <>
      {balances.length === 0 ? (
        <NetworkDown caip2={display.caip2} networkName={display.networkName} retry={retry}>
          {text.balanceUnknown}
        </NetworkDown>
      ) : (
        <ForwardCard payment={payment} wallets={wallets} recipientRef={recipientRef} onSent={onSent} />
      )}
      <TokenAccount payment={payment} wallets={wallets} />
      <RecoverCommand payment={payment} />
    </>
  );
}

interface ForwardScreenProps {
  readonly terms: PaymentTerms;
  readonly payment: VerifiedPayment | undefined;
  readonly recipientRef: Ref<HTMLDivElement>;
  readonly retry: Retry;
}

export function ForwardScreen({ terms, payment, recipientRef, retry }: ForwardScreenProps) {
  const { forward: text, record } = useText();
  const { href } = usePayEnvironment();
  const wallets = useBrowserWallets(terms);
  const [sentAs, setSentAs] = useState<string>();
  usePageTitle(sentAs === undefined ? text.title : text.sent);
  const recordHref = href(`/x/${terms.id}`);

  if (sentAs !== undefined) {
    return (
      <SentCard heading={text.sent} next={text.sentNext} caip2={terms.display.caip2} hash={sentAs}>
        <Link href={recordHref} className={buttonVariants({ variant: 'outline', className: 'self-start' })}>
          {text.back}
        </Link>
      </SentCard>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <BackLink href={recordHref}>{text.back}</BackLink>
        <PageHeading>{text.title}</PageHeading>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <NetworkBadge name={terms.display.networkName} testnet={terms.display.testnet} className="text-foreground" />
          <span>
            {record.ref} <CopyValue className="text-foreground">{terms.paymentRef}</CopyValue>
          </span>
        </div>
      </div>
      <Alert data-testid="explorer-forward-header" data-source="local" variant="warning">
        <ShieldAlertIcon />
        <AlertDescription>{text.audience}</AlertDescription>
      </Alert>
      {payment === undefined ? (
        <Skeleton aria-busy="true" className="h-80 rounded-2xl" />
      ) : (
        <Forward payment={payment} wallets={wallets} recipientRef={recipientRef} onSent={setSentAs} retry={retry} />
      )}
    </div>
  );
}
