import type { Balance } from '@zkpay/core';
import { Alert, AlertDescription } from '@zkpay/ui/components/alert';
import { buttonVariants } from '@zkpay/ui/components/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { CopyButton } from '@zkpay/ui/components/copy-button';
import { CopyValue } from '@zkpay/ui/components/copy-value';
import { Link } from '@zkpay/ui/components/link';
import { Skeleton } from '@zkpay/ui/components/skeleton';
import { focusTarget } from '@zkpay/ui/lib/focus-target';
import { RECOVER_CLI } from '@zkpay/ui/lib/recover-cli';
import { AddressBlock } from '@zkpay/ui/payment/address-block';
import { NetworkBadge } from '@zkpay/ui/payment/network-badge';
import { CircleCheckIcon, SendIcon, ShieldAlertIcon } from 'lucide-react';
import { useRef, useState, type Ref } from 'react';
import { Note } from '../../components/AddressNotes.tsx';
import { BackLink } from '../../components/BackLink.tsx';
import { Bill } from '../../components/Bill.tsx';
import { DisclosureCard } from '../../components/DisclosureCard.tsx';
import { NetworkDown } from '../../components/NetworkDown.tsx';
import { StatusCard } from '../../components/StatusCard.tsx';
import { TransactionLink } from '../../components/TransactionLink.tsx';
import { usePayEnvironment } from '../../environment.ts';
import { useLanguage, usePageTitle, useText } from '../../language.tsx';
import { coinName, type Coin } from '../../money.ts';
import type { PaymentTerms, VerifiedPayment } from '../../pipeline.ts';
import { getRecoverRpcUrl } from '../../rpc.ts';
import { formatSol, useSolanaCosts } from '../../solana-costs.ts';
import { splitOf } from '../../split.ts';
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

/** Sui keeps money at an address in two forms, and each one moves on its own. */
function BalanceBill({ balance: { amount, form = '' }, coin }: BalanceBillProps) {
  const { forward: text, record } = useText();
  const formNames: Readonly<Record<string, string>> = record.balanceForms;
  return (
    <div className="flex flex-col gap-2 text-sm not-last:border-b not-last:pb-4">
      {form in formNames ? <h3 className="font-medium">{formNames[form]}</h3> : null}
      <Bill amount={amount} coin={coin} from={text.atAddress} to={text.toRecipient} />
      {splitOf(amount) === undefined && amount > 0n ? <p className="text-warning">{text.tooSmall}</p> : null}
    </div>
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
  const canForward = balances.some(({ amount }) => splitOf(amount) !== undefined);
  return (
    <Card>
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
              balances.map((balance) => <BalanceBill key={balance.form ?? 'balance'} balance={balance} coin={coin} />)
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
  const { tokenAccountRent } = useSolanaCosts(payment);
  const panel = useRef<HTMLDivElement>(null);
  const [createdIn, setCreatedIn] = useState<string>();
  if (createdIn === undefined && (tokenAccountRent === undefined || wallets.length === 0)) return null;
  return (
    <div ref={panel}>
      {createdIn === undefined ? (
        <DisclosureCard title={text.account(coinName(payment.coin, language))}>
          <p>{text.accountHint(formatSol(tokenAccountRent ?? 0n, 5, language))}</p>
          <div className="text-foreground">
            <WalletAction
              payment={payment}
              wallets={wallets}
              label={text.createAccount}
              send={createTokenAccount}
              onSent={(hash) => {
                setCreatedIn(hash);
                if (panel.current !== null) focusTarget(panel.current);
              }}
            />
          </div>
        </DisclosureCard>
      ) : (
        <Alert variant="success">
          <CircleCheckIcon />
          <AlertDescription className="text-foreground">
            <p>
              {text.accountCreated} <TransactionLink caip2={payment.display.caip2} hash={createdIn} />
            </p>
          </AlertDescription>
        </Alert>
      )}
    </div>
  );
}

function RecoverCommand({ payment: { activeRpcUrl, display, id } }: Pick<ToolProps, 'payment'>) {
  const { forward: text } = useText();
  const source = getRecoverRpcUrl(display.caip2, activeRpcUrl) ?? '<RPC_URL>';
  const command = `${RECOVER_CLI} sweep ${id} --rpc ${source} --key env:SWEEPER_KEY`;
  return (
    <Card data-testid="explorer-forward-recovery-panel" data-source="local">
      <CardHeader>
        <CardTitle>{text.cli}</CardTitle>
        <CardDescription>{text.cliHint}</CardDescription>
      </CardHeader>
      <CardContent className="items-start">
        <CopyValue className="w-full rounded-xl border bg-muted p-4 text-sm wrap-anywhere">{command}</CopyValue>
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

/** No page of a payer links here, and there is no field for a recipient. */
export function ForwardScreen({ terms, payment, recipientRef, retry }: ForwardScreenProps) {
  const { forward: text, record } = useText();
  const { href } = usePayEnvironment();
  const wallets = useBrowserWallets(terms);
  const [sentAs, setSentAs] = useState<string>();
  usePageTitle(sentAs === undefined ? text.title : text.sent);
  const recordHref = href(`/x/${terms.id}`);

  if (sentAs !== undefined) {
    return (
      <StatusCard takesFocus look={{ variant: 'info', Icon: SendIcon }} heading={text.sent} lines={[text.sentNext]}>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
          <Link href={recordHref} className={buttonVariants({ variant: 'outline' })}>
            {text.back}
          </Link>
          <TransactionLink caip2={terms.display.caip2} hash={sentAs} />
        </div>
      </StatusCard>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <BackLink href={recordHref}>{text.back}</BackLink>
        <h1 className="text-2xl font-semibold text-balance">{text.title}</h1>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <NetworkBadge name={terms.display.networkName} testnet={terms.display.testnet} className="text-foreground" />
          <span>
            {record.ref} <CopyValue className="text-foreground">{terms.paymentRef}</CopyValue>
          </span>
        </div>
      </div>
      <Alert data-testid="explorer-forward-header" data-source="local" variant="warning">
        <ShieldAlertIcon />
        <AlertDescription className="text-foreground">{text.audience}</AlertDescription>
      </Alert>
      {payment === undefined ? (
        <Skeleton aria-busy="true" className="h-80 rounded-2xl" />
      ) : (
        <Forward payment={payment} wallets={wallets} recipientRef={recipientRef} onSent={setSentAs} retry={retry} />
      )}
    </div>
  );
}
