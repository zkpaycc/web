import type { SolanaReader } from '@zkpay/core';
import { TOKEN_2022_PROGRAM_ID, computeFreshDestinationMinimum } from '@zkpay/sdk/solana';
import { CLASSIC_SPL_ATA_SIZE, TOKEN_2022_MIN_ATA_SIZE, fetchSolanaMinimumRent } from '@zkpay/wallets';
import { useEffect, useState } from 'react';
import { usePayEnvironment } from './environment.ts';
import type { Language } from './language.tsx';
import { formatMoney, type Coin } from './money.ts';
import { sumOf, type PaymentTerms, type VerifiedPayment } from './pipeline.ts';

const SOL: Coin = { symbol: 'SOL', decimals: 9, isNative: true };

/** What Solana charged for an empty account, a token account and a Token-2022 account when this was written. */
const EMPTY_ACCOUNT_LAMPORTS = 329_600n;
const TOKEN_ACCOUNT_LAMPORTS = 754_000n;
const TOKEN_2022_ACCOUNT_LAMPORTS = 770_000n;

/** In lamports. */
export interface SolanaCosts {
  /** The network refuses a smaller payment to an address that holds nothing yet. */
  readonly minimum?: bigint;
  readonly isRecipientEmpty?: boolean;
  readonly tokenAccountRent?: bigint;
}

/** Rounds up, because an amount that is a little too small would be refused. */
export function formatSol(lamports: bigint, decimals: number, language: Language): string {
  const step = 10n ** BigInt(SOL.decimals - decimals);
  return formatMoney(((lamports + step - 1n) / step) * step, SOL, language);
}

async function rentFor(
  bytes: number,
  usual: bigint,
  { activeRpcUrl }: VerifiedPayment,
  fetchFn: typeof fetch,
): Promise<bigint> {
  if (activeRpcUrl === undefined) return usual;
  return fetchSolanaMinimumRent(activeRpcUrl, bytes, fetchFn).catch(() => usual);
}

async function readCoinCosts(payment: VerifiedPayment, fetchFn: typeof fetch): Promise<SolanaCosts> {
  if (sumOf(payment.balances) > 0n) return {};
  const reader = payment.reader as SolanaReader | undefined;
  const [rent, recipientBalance] = await Promise.all([
    rentFor(0, EMPTY_ACCOUNT_LAMPORTS, payment, fetchFn),
    reader?.getBalance(payment.destination).catch(() => undefined),
  ]);
  return recipientBalance === 0n
    ? { minimum: computeFreshDestinationMinimum(rent), isRecipientEmpty: true }
    : { minimum: rent };
}

async function readTokenCosts(payment: VerifiedPayment, fetchFn: typeof fetch): Promise<SolanaCosts> {
  const { depositAta, tokenProgram } = payment.deposit.extras;
  const reader = payment.reader as SolanaReader | undefined;
  const account =
    typeof depositAta === 'string' ? await reader?.getAccountInfo(depositAta).catch(() => null) : undefined;
  if (account) return {};
  const isToken2022 = tokenProgram === TOKEN_2022_PROGRAM_ID;
  return {
    tokenAccountRent: isToken2022
      ? await rentFor(TOKEN_2022_MIN_ATA_SIZE, TOKEN_2022_ACCOUNT_LAMPORTS, payment, fetchFn)
      : await rentFor(CLASSIC_SPL_ATA_SIZE, TOKEN_ACCOUNT_LAMPORTS, payment, fetchFn),
  };
}

/** What a first payment to an address usually costs, to show until the network has said it. */
export function usualSolanaCosts({ coin, decoded }: PaymentTerms): SolanaCosts {
  if (decoded.familyName !== 'solana') return {};
  return coin.isNative ? { minimum: EMPTY_ACCOUNT_LAMPORTS } : { tokenAccountRent: TOKEN_ACCOUNT_LAMPORTS };
}

export function useSolanaCosts(payment: VerifiedPayment | undefined): SolanaCosts | undefined {
  const { fetchFn } = usePayEnvironment();
  const [costs, setCosts] = useState<SolanaCosts>();

  useEffect(() => {
    if (payment?.decoded.familyName !== 'solana') return undefined;
    let isWanted = true;
    const readCosts = payment.coin.isNative ? readCoinCosts : readTokenCosts;
    void readCosts(payment, fetchFn).then((read) => {
      if (isWanted) setCosts(read);
    });
    return () => {
      isWanted = false;
    };
  }, [payment, fetchFn]);

  return costs;
}
