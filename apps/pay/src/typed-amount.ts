import { AmountError, parseExactDecimal } from '@zkpay/i18n';
import type { Language } from './language.tsx';
import type { Coin } from './money.ts';
import { formatSol, type SolanaCosts } from './solana-costs.ts';

export interface TypedAmount {
  readonly amount?: bigint;
  readonly problem?: string;
}

export function readTypedAmount(
  typed: string,
  { decimals }: Coin,
  { minimum }: SolanaCosts,
  language: Language,
): TypedAmount {
  const { amount: text, address } = language.text;
  if (typed.trim() === '') return {};
  try {
    const amount = parseExactDecimal(typed.trim(), decimals);
    if (minimum === undefined || amount >= minimum) return { amount };
    return { problem: address.accountMinimum(formatSol(minimum, 7, language)) };
  } catch (error) {
    if (!(error instanceof AmountError)) throw error;
    const problems = {
      not_plain: text.notPlain,
      too_many_decimals: text.tooManyDecimals(decimals),
      zero: text.zero,
    };
    return { problem: problems[error.problem] };
  }
}
