export const SUPPORTED_LOCALES = ['en', 'ar'] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

export const localeDirection = (locale: SupportedLocale): 'ltr' | 'rtl' => (locale === 'ar' ? 'rtl' : 'ltr');

interface WantedLocales {
  readonly saved: string | null;
  readonly browserLocales: readonly string[];
}

/** The first of these languages that the app speaks, with the one the reader chose here before all others. */
export function resolveLocale({ saved, browserLocales }: WantedLocales): SupportedLocale {
  for (const wanted of [saved ?? '', ...browserLocales]) {
    const language = wanted.toLowerCase().split('-')[0];
    const spoken = SUPPORTED_LOCALES.find((locale) => locale === language);
    if (spoken !== undefined) return spoken;
  }
  return 'en';
}

/** In the form that wallets accept, such as `1250.00`: without separators, and with a point in every language. */
export function formatExactDecimal(atomic: bigint, decimals: number, minFractionDigits = 0): string {
  const negative = atomic < 0n;
  const abs = negative ? -atomic : atomic;
  if (decimals <= 0) {
    return `${negative ? '-' : ''}${abs.toString(10)}`;
  }
  const base = 10n ** BigInt(decimals);
  const whole = abs / base;
  const fracRaw = (abs % base).toString(10).padStart(decimals, '0');
  const trimmed = fracRaw.replace(/0+$/, '');
  const minDigits = Math.min(decimals, Math.max(0, minFractionDigits));
  const frac = trimmed.length < minDigits ? trimmed.padEnd(minDigits, '0') : trimmed;
  const sign = negative ? '-' : '';
  return frac.length > 0 ? `${sign}${whole.toString(10)}.${frac}` : `${sign}${whole.toString(10)}`;
}

const PLAIN_DECIMAL_RE = /^\d+(?:\.\d+)?$/;

export type AmountProblem = 'not_plain' | 'too_many_decimals' | 'zero';

/** Its message is English. An app in more languages words the `problem` itself. */
export class AmountError extends Error {
  readonly problem: AmountProblem;

  constructor(problem: AmountProblem, message: string) {
    super(message);
    this.name = 'AmountError';
    this.problem = problem;
  }
}

/** Throws an `AmountError`. */
export function parseExactDecimal(text: string, decimals: number): bigint {
  if (!PLAIN_DECIMAL_RE.test(text)) {
    throw new AmountError('not_plain', 'Enter the amount as plain digits, for example 10.00.');
  }
  const [whole = '', fraction = ''] = text.split('.');
  if (fraction.length > decimals) {
    throw new AmountError('too_many_decimals', `This asset has at most ${String(decimals)} decimals.`);
  }
  const units = BigInt(whole + fraction.padEnd(decimals, '0'));
  if (units === 0n) {
    throw new AmountError('zero', 'Enter an amount greater than zero.');
  }
  return units;
}

/**
 * A payer compares an amount with the one in their wallet, so it has the digits 0 to 9 in every language. For Arabic
 * the default of a browser depends on the age of its language data.
 */
const DIGITS = { numberingSystem: 'latn' } as const;

/** `differsFromCopy` says whether a payer has to see the exact amount next to the one in their own format. */
export function formatDisplayAmount(
  atomic: bigint,
  decimals: number,
  locale: string,
  minFractionDigits = 2,
): { readonly display: string; readonly copyValue: string; readonly differsFromCopy: boolean } {
  const copyValue = formatExactDecimal(atomic, decimals, minFractionDigits);
  const [whole = '0', fraction = ''] = copyValue.split('.');
  const format = new Intl.NumberFormat(locale, { ...DIGITS, useGrouping: true });
  const decimalSign = format.formatToParts(1.1).find(({ type }) => type === 'decimal')?.value ?? '.';
  const display = [format.format(BigInt(whole)), fraction].filter((part) => part !== '').join(decimalSign);
  return {
    display,
    copyValue,
    differsFromCopy: display !== copyValue,
  };
}

export function formatCount(count: number, locale: string): string {
  return new Intl.NumberFormat(locale, DIGITS).format(count);
}

export function formatLocalTime(date: Date, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    ...DIGITS,
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

/** For a screen reader, which would read an address as words. */
export function spellAddress(
  groups: readonly string[],
  markedIndex: number,
  caseSensitive: boolean,
  words: { readonly markedGroup: string; readonly capital: string; readonly lower: string } = {
    markedGroup: 'marked group',
    capital: 'capital',
    lower: 'lower',
  },
): string {
  return groups
    .map((group, idx) => {
      const spelled = Array.from(group)
        .map((ch) => {
          if (caseSensitive && /[A-Z]/.test(ch)) {
            return `${words.capital} ${ch}`;
          }
          if (caseSensitive && /[a-z]/.test(ch)) {
            return `${words.lower} ${ch}`;
          }
          return ch;
        })
        .join(' ');
      return idx === markedIndex ? `${words.markedGroup}: ${spelled}` : spelled;
    })
    .join(', ');
}
