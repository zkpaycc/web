/**
 * Locale detection, RTL direction rules, Intl formatters, and screen-reader address spelling (`DS-03`).
 */

export const SUPPORTED_LOCALES = ['en', 'ar'] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

const RTL_LANGS = new Set(['ar', 'fa', 'he', 'ur']);

export function isRtlLocale(locale: string): boolean {
  const base = locale.toLowerCase().split('-')[0] ?? 'en';
  return RTL_LANGS.has(base);
}

export function localeDirection(locale: string): 'ltr' | 'rtl' {
  return isRtlLocale(locale) ? 'rtl' : 'ltr';
}

export function resolveLocale(options: {
  readonly forced?: string;
  readonly saved?: string | null;
  readonly browserLocales?: readonly string[];
}): SupportedLocale {
  const candidates: string[] = [];
  if (options.forced !== undefined && options.forced.length > 0) {
    candidates.push(options.forced);
  }
  if (options.saved !== undefined && options.saved !== null && options.saved.length > 0) {
    candidates.push(options.saved);
  }
  if (options.browserLocales !== undefined) {
    candidates.push(...options.browserLocales);
  }

  for (const cand of candidates) {
    const base = cand.toLowerCase().split('-')[0];
    if (base === 'en' || base === 'ar') {
      return base;
    }
  }
  return 'en';
}

/**
 * Formats an exact atomic bigint into plain ASCII dot-decimal copy form (`25.00`, never grouped).
 */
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
 * Formats an atomic amount for locale display using `Intl.NumberFormat` without floating-point precision loss.
 * Also returns whether the localised representation differs from the plain ASCII copy string (`D-172`:
 * avoids duplicating `"25.00"` when display already equals exact copy form).
 */
export function formatDisplayAmount(
  atomic: bigint,
  decimals: number,
  locale: string,
  minFractionDigits = 2,
): { readonly display: string; readonly copyValue: string; readonly differsFromCopy: boolean } {
  const copyValue = formatExactDecimal(atomic, decimals, minFractionDigits);
  const [wholeStr = '0', fracStr = ''] = copyValue.split('.');
  const wholeNum = BigInt(wholeStr);

  // Format integer part with locale grouping via BigInt support in Intl.NumberFormat
  const parts = new Intl.NumberFormat(locale, {
    useGrouping: true,
    maximumFractionDigits: 0,
  }).formatToParts(wholeNum);
  const wholeFormatted = parts.map((p) => p.value).join('');

  const decimalSep =
    new Intl.NumberFormat(locale, { minimumFractionDigits: 1 })
      .formatToParts(1.1)
      .find((p) => p.type === 'decimal')?.value ?? '.';

  // Localise digits in fractional part if locale uses non-ASCII numerals
  const digitMap = Array.from({ length: 10 }, (_, d) =>
    new Intl.NumberFormat(locale, { useGrouping: false }).format(d),
  );
  const localFrac = fracStr.replace(/[0-9]/g, (ch) => digitMap[Number(ch)] ?? ch);

  const display = localFrac.length > 0 ? `${wholeFormatted}${decimalSep}${localFrac}` : wholeFormatted;
  return {
    display,
    copyValue,
    differsFromCopy: display !== copyValue,
  };
}

export function formatLocalTime(date: Date, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

/**
 * Produces screen-reader text spelling each character of each address group, announcing
 * `marked group` and character case for case-sensitive encodings (`DS-03`, `DS-04`).
 */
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
