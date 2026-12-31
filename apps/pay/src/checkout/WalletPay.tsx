import { markedGroup } from '@zkpay/core';
import { Button } from '@zkpay/ui/components/button';
import { CopyValue } from '@zkpay/ui/components/copy-value';
import { AlertTriangleIcon, CircleCheckIcon, LoaderCircleIcon, WalletIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Note } from '../components/Note.tsx';
import { SpokenNote } from '../components/SpokenNote.tsx';
import { shorten } from '../components/TransactionLink.tsx';
import { usePayEnvironment } from '../environment.ts';
import { useLanguage, type Language } from '../language.tsx';
import { describeAmount, formatMoney } from '../money.ts';
import { sumOf, type PaymentTerms, type VerifiedPayment } from '../pipeline.ts';
import type { BrowserWallet } from '../wallets/browser-wallets.ts';
import { explainWalletError, type WalletProblem } from '../wallets/wallet-problem.ts';
import { WalletButtons } from '../wallets/WalletButtons.tsx';
import { WalletProblemAlert } from '../wallets/WalletProblemAlert.tsx';
import { sendPayment } from './send-payment.ts';
import { readWalletBalances, type WalletBalances } from './wallet-balance.ts';

function actionOf(
  { name, connection }: BrowserWallet,
  { display, coin }: PaymentTerms,
  amount: bigint | undefined,
  language: Language,
): string {
  const { wallet: text } = language.text;
  if (connection?.isOnNetwork === false) return text.switchTo(name, display.networkName);
  return text.pay(describeAmount(amount, coin, language), name);
}

type Notice =
  | { readonly kind: 'confirm'; readonly wallet: BrowserWallet; readonly isDirect: boolean }
  | { readonly kind: 'submitted'; readonly wallet: BrowserWallet }
  | { readonly kind: 'switched'; readonly wallet: BrowserWallet }
  | { readonly kind: 'problem'; readonly wallet: BrowserWallet; readonly problem: WalletProblem };

interface WalletNoticeProps {
  readonly notice: Notice;
  readonly payment: VerifiedPayment;
}

function WalletNotice({ notice, payment }: WalletNoticeProps) {
  const language = useLanguage();
  const { wallet: text } = language.text;
  const { name } = notice.wallet;
  const { networkName } = payment.display;

  if (notice.kind === 'confirm') {
    if (notice.isDirect) {
      return <SpokenNote variant="info" Icon={WalletIcon} lines={[text.confirmDirect(name)]} />;
    }
    const { groups, index } = markedGroup(payment.deposit.address);
    return <SpokenNote variant="info" Icon={WalletIcon} lines={[text.confirm(name, groups[index] ?? '')]} />;
  }
  if (notice.kind === 'submitted') {
    return (
      <SpokenNote
        variant="info"
        Icon={LoaderCircleIcon}
        isSpinning
        lines={[text.submitted(name)]}
      />
    );
  }
  if (notice.kind === 'switched') {
    return <SpokenNote variant="success" Icon={CircleCheckIcon} lines={[text.switched(name, networkName)]} />;
  }
  return <WalletProblemAlert problem={notice.problem} wallet={name} networkName={networkName} advice={text.failed} />;
}

export interface SentTransfer {
  readonly wallet: string;
  readonly hash: string;
}

interface WalletPayProps {
  readonly terms: PaymentTerms;
  readonly wallets: readonly BrowserWallet[];
  readonly payment: VerifiedPayment | undefined;
  readonly amount: bigint | undefined;
  readonly obstacle: string | undefined;
  readonly isContractBusy: boolean;
  readonly onSent: (transfer: SentTransfer) => void;
  readonly quickAmounts?: readonly string[] | undefined;
  readonly onPickQuickAmount?: ((value: string) => void) | undefined;
  readonly onBalanceWarnings?: ((warnings: readonly string[]) => void) | undefined;
}

export function WalletPay({
  terms,
  wallets,
  payment,
  amount,
  obstacle,
  isContractBusy,
  onSent,
  quickAmounts,
  onPickQuickAmount,
  onBalanceWarnings,
}: WalletPayProps) {
  const language = useLanguage();
  const { wallet: text } = language.text;
  const { options, fetchFn } = usePayEnvironment();
  const [notice, setNotice] = useState<Notice>();
  const [balances, setBalances] = useState<WalletBalances>();
  const [main] = wallets;

  const connectedAddress = main?.connection?.isOnNetwork ? main.connection.address : undefined;
  const tokenContract = terms.display.contractAddress;
  useEffect(() => {
    if (connectedAddress === undefined || amount === undefined) {
      setBalances(undefined);
      return;
    }
    let cancelled = false;
    void readWalletBalances(terms.display.caip2, connectedAddress, tokenContract, options.rpcOverrideUrls, fetchFn).then(
      (result) => {
        if (!cancelled) setBalances(result);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [terms.display.caip2, connectedAddress, tokenContract, amount, options.rpcOverrideUrls, fetchFn]);

  const hint = obstacle ?? (amount === undefined ? text.amountFirst : undefined);
  const lowToken =
    amount !== undefined && balances?.token !== undefined && balances.token < amount ? balances.token : undefined;
  const lowGas =
    tokenContract !== undefined && balances?.native !== undefined && balances.native === 0n;
  const nativeSymbol = terms.display.caip2.startsWith('solana:')
    ? 'SOL'
    : terms.display.caip2.startsWith('sui:')
      ? 'SUI'
      : 'ETH';

  const balanceWarnings = [
    ...(lowToken !== undefined && amount !== undefined
      ? [text.balanceShort(formatMoney(lowToken, terms.coin, language), formatMoney(amount, terms.coin, language))]
      : []),
    ...(lowGas ? [text.noGas(nativeSymbol)] : []),
  ];
  const warningsKey = balanceWarnings.join('\n');

  useEffect(() => {
    onBalanceWarnings?.(warningsKey === '' ? [] : warningsKey.split('\n'));
  }, [warningsKey, onBalanceWarnings]);

  if (main === undefined) return null;

  const pay = async (wallet: BrowserWallet): Promise<void> => {
    if (payment === undefined || amount === undefined) return;
    const isDirect = payment.display.caip2.startsWith('eip155:')
      ? payment.decoded.terms.asset === undefined && sumOf(payment.balances) === 0n && amount > 1n
      : payment.display.caip2.startsWith('sui:')
        ? amount > 1n && !isContractBusy
        : true;
    setNotice({ kind: 'confirm', wallet, isDirect });
    try {
      const outcome = await sendPayment(
        wallet,
        { payment, amount, isContractBusy, options },
        {
          onExecutionMode: (mode) => {
            setNotice({ kind: 'confirm', wallet, isDirect: mode === 'direct-settle' });
          },
          onSubmitted: () => {
            setNotice({ kind: 'submitted', wallet });
          },
        },
      );
      if (outcome.kind === 'switched') {
        setNotice({ kind: 'switched', wallet });
        return;
      }
      setNotice(undefined);
      onSent({ wallet: wallet.name, hash: outcome.hash });
    } catch (error) {
      setNotice({ kind: 'problem', wallet, problem: explainWalletError(error) });
    }
  };

  return (
    <section aria-label={text.heading} data-pay-control="true" className="flex flex-col gap-3">
      {quickAmounts !== undefined && quickAmounts.length > 0 && onPickQuickAmount !== undefined ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">{text.quickAmounts}</span>
          {quickAmounts.map((preset) => (
            <Button
              key={preset}
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                onPickQuickAmount(preset);
              }}
            >
              {preset} {terms.coin.symbol}
            </Button>
          ))}
        </div>
      ) : null}
      <WalletButtons
        wallets={wallets}
        actionOf={(wallet) => actionOf(wallet, terms, amount, language)}
        isDisabled={payment === undefined || hint !== undefined}
        busy={notice?.kind === 'confirm' || notice?.kind === 'submitted' ? notice.wallet : undefined}
        onChoose={(wallet) => void pay(wallet)}
      />
      {onBalanceWarnings === undefined && balanceWarnings.length > 0 ? (
        <SpokenNote variant="warning" Icon={AlertTriangleIcon} lines={balanceWarnings} />
      ) : null}
      {hint === undefined ? null : <Note>{hint}</Note>}
      {notice === undefined || payment === undefined ? null : (
        <div key={notice.kind} className="min-h-14 motion-safe:animate-stage-enter">
          <WalletNotice notice={notice} payment={payment} />
        </div>
      )}
      <div className="flex flex-col gap-1 text-sm text-pretty text-muted-foreground">
        {main.connection === undefined ? (
          <p>{text.connectFirst}</p>
        ) : (
          <p>
            {text.payingFrom} <CopyValue className="text-foreground">{shorten(main.connection.address)}</CopyValue>
            {main.connection.isOnNetwork ? null : ` (${text.onAnotherNetwork})`}
          </p>
        )}
        <p>{text.plainTransfer}</p>
      </div>
    </section>
  );
}
