import type { Payment } from '@zkpay/sdk';
import type { StatusText } from '@zkpay/i18n';
import { isPaymentStatus } from '@zkpay/ui/lib/payment-status';
import type { Language } from '../language.tsx';
import { formatMoney, listedCoin } from '../money.ts';
import type { VerifiedPayment } from '../pipeline.ts';
import { PAY_REGISTRY, sharesContract } from '../registry.ts';
import { isForwarded, type PaymentProgress } from '../payment-progress.ts';

function strayTransfer(payment: Payment | null, status: string): Payment['transfers'][number] | undefined {
  return payment?.transfers.find(({ match }) => match === status);
}

export interface StatusAnswers extends StatusText {
  readonly blindSpot?: string;
}

export function describeStatus(
  { status, source, received, missing }: PaymentProgress,
  payment: Payment | null,
  { decoded, display, coin, apiDegraded }: VerifiedPayment,
  language: Language,
): StatusAnswers {
  const { status: text } = language.text;
  if (!isPaymentStatus(status)) return text.unknown(status);

  const money = (amount: bigint): string => formatMoney(amount, coin, language);
  const asked = decoded.terms.amount ?? 0n;
  const threshold = display.registryAsset?.sweepThreshold;
  const stray = strayTransfer(payment, status);
  const strayCoin = stray && listedCoin(stray.asset);
  const answers = text.cards[status]({
    network: display.networkName,
    received: money(received),
    asked: money(asked),
    missing: money(missing),
    surplus: money(received - asked),
    stray: stray && strayCoin && formatMoney(BigInt(stray.amount), strayCoin, language),
    strayNetwork: stray && PAY_REGISTRY.getNetwork(stray.network)?.name,
    canStrayMove: stray !== undefined && sharesContract(stray.network, display.caip2),
    minimum: threshold === undefined ? undefined : money(BigInt(threshold)),
    isWithRecipient: payment !== null && isForwarded(payment),
  });

  if (source === 'zkpay') return answers;
  const canMissMoney = status === 'waiting' || status === 'partial';
  const reasons = [...(apiDegraded ? [text.zkpayDown] : []), ...(canMissMoney ? [text.balanceOnly] : [])];
  const withBlindSpot = reasons.length === 0 ? answers : { ...answers, blindSpot: reasons.join(' ') };
  if (status === 'seen') return { ...withBlindSpot, next: text.seenOnNetworkNext };
  if (status === 'arrivals') return { ...withBlindSpot, next: text.arrivedOnNetworkNext };
  return withBlindSpot;
}
