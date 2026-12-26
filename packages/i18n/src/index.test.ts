import { describe, expect, it } from 'vitest';
import {
  SUPPORTED_LOCALES,
  createUiStrings,
  displayDomain,
  formatCount,
  formatDisplayAmount,
  formatExactDecimal,
  formatLocalTime,
  localeDirection,
  parseExactDecimal,
  resolveLocale,
  spellAddress,
  validateReturnUrl,
} from './index.ts';

describe.each(['ar', 'ar-EG', 'fa'])('the digits 0 to 9 for a reader in "%s"', (locale) => {
  const digitsOf = (text: string): string => text.replace(/\D/g, '');

  it('are in an amount, as in the wallet that pays it', () => {
    expect(digitsOf(formatDisplayAmount(1_234_567_890n, 6, locale).display)).toBe('123456789');
  });

  it('are in a count', () => {
    expect(digitsOf(formatCount(1234, locale))).toBe('1234');
  });

  it('are in a time', () => {
    expect(digitsOf(formatLocalTime(new Date(2026, 6, 15, 10, 45), locale))).toContain('1045');
  });
});

describe('the language of a visitor', () => {
  it.each([
    ['the one they chose here before', 'ar', ['en-US'], 'ar'],
    ["the first of their browser's that this app speaks", null, ['fr-FR', 'AR-SA', 'en'], 'ar'],
    ['English when the app speaks none of them', 'xx', ['fr-FR', 'english'], 'en'],
  ])('is %s', (_which, saved, browserLocales, expected) => {
    expect(resolveLocale({ saved, browserLocales })).toBe(expected);
  });

  it('decides which way the page is read', () => {
    expect(SUPPORTED_LOCALES.map(localeDirection)).toEqual(['ltr', 'rtl']);
  });
});

describe('parseExactDecimal', () => {
  it.each([
    ['25.00', 6, 25_000_000n],
    ['25', 18, 25_000_000_000_000_000_000n],
    ['0.000001', 6, 1n],
    ['9007199254740993', 0, 9_007_199_254_740_993n],
  ])('turns %s with %i decimals into the exact smallest units', (text, decimals, units) => {
    expect(parseExactDecimal(text, decimals)).toBe(units);
  });

  it.each(['', '-1', '+1', '1,000', '1e3', '.5', '5.', '1.2.3', ' 1', '0x10', 'abc'])(
    'refuses "%s"',
    (text) => {
      expect(() => parseExactDecimal(text, 6)).toThrow('Enter the amount as plain digits');
    },
  );

  it('refuses more decimals than the coin has, and zero', () => {
    expect(() => parseExactDecimal('1.0000001', 6)).toThrow('at most 6 decimals');
    expect(() => parseExactDecimal('0.00', 6)).toThrow('greater than zero');
  });
});

describe('@zkpay/i18n (DS-03, UX-01, D-172)', () => {
  it('normalizes domains and flags punycode without a PSL bundle', () => {
    const plain = displayDomain('https://Shop.Example.com./return?x=1');
    expect(plain).toMatchObject({
      hostname: 'shop.example.com',
      isPunycode: false,
      isIp: false,
      isLocalhost: false,
    });

    const puny = displayDomain('https://xn--pypal-4ve.com/checkout');
    expect(puny?.isPunycode).toBe(true);
    expect(puny?.hostname).toBe('xn--pypal-4ve.com');

    const unicodeIdn = displayDomain('https://münchen.de/order/1');
    expect(unicodeIdn?.isPunycode).toBe(true);
    expect(unicodeIdn?.hostname).toBe('xn--mnchen-3ya.de');

    expect(validateReturnUrl('javascript:alert(1)').ok).toBe(false);
    expect(validateReturnUrl('data:text/html,<h1>x</h1>').ok).toBe(false);
    expect(validateReturnUrl('//evil.com/phish').ok).toBe(false);
    expect(validateReturnUrl('   //evil.com/phish').ok).toBe(false);
    expect(validateReturnUrl('http://shop.example.com').ok).toBe(false);
    expect(validateReturnUrl('https://1.2.3.4/thanks').ok).toBe(false);
    expect(validateReturnUrl('https://127.0.0.1/thanks').ok).toBe(false);
    expect(validateReturnUrl('http://127.0.0.1:5173/ok', { allowLocalhost: true }).ok).toBe(false);
    expect(validateReturnUrl('https://2130706433/thanks').ok).toBe(false);
    expect(validateReturnUrl('https://[::1]/thanks').ok).toBe(false);
    expect(validateReturnUrl('https://[2001:db8::1]/thanks').ok).toBe(false);
    expect(validateReturnUrl('http://localhost:5173/ok').ok).toBe(false);
    expect(validateReturnUrl('https://localhost:5173/ok').ok).toBe(false);
    expect(validateReturnUrl('http://localhost:5173/ok', { allowLocalhost: true }).ok).toBe(true);
    expect(validateReturnUrl('https://user:pass@shop.example.com').ok).toBe(false);
    expect(validateReturnUrl('https://user@shop.example.com').ok).toBe(false);
    expect(validateReturnUrl('https://@shop.example.com').ok).toBe(false);

    const validHttps = validateReturnUrl('https://shop.example.com/thanks?order=42');
    expect(validHttps.ok).toBe(true);
    if (validHttps.ok) {
      expect(validHttps.url).toBe('https://shop.example.com/thanks?order=42');
      expect(validHttps.domain.hostname).toBe('shop.example.com');
    }

    const validIdn = validateReturnUrl('https://münchen.de/thanks');
    expect(validIdn.ok).toBe(true);
    if (validIdn.ok) {
      expect(validIdn.domain.isPunycode).toBe(true);
      expect(validIdn.domain.hostname).toBe('xn--mnchen-3ya.de');
    }
  });

  it('PAY-08: translates all 12 payment statuses in Arabic with zero English fallbacks', () => {
    const en = createUiStrings('en');
    const ar = createUiStrings('ar');
    const keys = Object.keys(en.statuses);
    expect(keys).toHaveLength(12);
    expect(Object.keys(ar.statuses).sort()).toEqual([...keys].sort());

    for (const key of keys) {
      const enEntry = en.statuses[key];
      const arEntry = ar.statuses[key];
      expect(enEntry).toBeDefined();
      expect(arEntry).toBeDefined();
      if (enEntry === undefined || arEntry === undefined) continue;
      expect(arEntry.heading.length).toBeGreaterThan(0);
      expect(arEntry.happened.length).toBeGreaterThan(0);
      expect(arEntry.safe.length).toBeGreaterThan(0);
      expect(arEntry.now.length).toBeGreaterThan(0);
      expect(arEntry.heading).not.toBe(enEntry.heading);
      expect(arEntry.happened).not.toBe(enEntry.happened);
      expect(arEntry.safe).not.toBe(enEntry.safe);
      expect(arEntry.now).not.toBe(enEntry.now);
    }
  });

  it('formats exact decimals and spells addresses for a screen reader', () => {
    expect(formatExactDecimal(25_000_000n, 6, 2)).toBe('25.00');
    expect(formatExactDecimal(100_500_000_000_000_000n, 18, 2)).toBe('0.1005');

    const enAmt = formatDisplayAmount(25_000_000n, 6, 'en-US', 2);
    expect(enAmt).toEqual({ display: '25.00', copyValue: '25.00', differsFromCopy: false });

    const deAmt = formatDisplayAmount(25_000_000n, 6, 'de-DE', 2);
    expect(deAmt.display).toBe('25,00');
    expect(deAmt.copyValue).toBe('25.00');
    expect(deAmt.differsFromCopy).toBe(true);

    const spelled = spellAddress(['0x9F', '3a6c', '7D20'], 2, false);
    expect(spelled).toContain('marked group: 7 D 2 0');

    const spelledCase = spellAddress(['TR7N', 'KQxG'], 1, true);
    expect(spelledCase).toContain('capital K capital Q lower x capital G');

    const en = createUiStrings('en');
    const ar = createUiStrings('ar');
    expect(en.unknownStatus.heading('future_state')).toBe('Status: future_state');
    expect(ar.locale).toBe('ar');
  });
});
