import { describe, expect, it } from 'vitest';
import {
  I18N_PACKAGE_NAME,
  createUiStrings,
  displayDomain,
  formatDisplayAmount,
  formatExactDecimal,
  isRtlLocale,
  localeDirection,
  resolveLocale,
  spellAddress,
  validateReturnUrl,
} from './index.ts';

describe('@zkpay/i18n (DS-03, UX-01, D-172)', () => {
  it('normalizes domains and flags punycode without a PSL bundle', () => {
    expect(I18N_PACKAGE_NAME).toBe('@zkpay/i18n');

    const plain = displayDomain('https://Shop.Example.com./return?x=1');
    expect(plain).toMatchObject({
      hostname: 'shop.example.com',
      isPunycode: false,
      isIp: false,
      isLocalhost: false,
    });

    const puny = displayDomain('https://xn--pypal-4ve.com/checkout');
    expect(puny?.isPunycode).toBe(true);
    expect(puny?.display).toContain('xn--pypal-4ve.com');

    expect(validateReturnUrl('javascript:alert(1)').ok).toBe(false);
    expect(validateReturnUrl('http://shop.example.com').ok).toBe(false);
    expect(validateReturnUrl('http://localhost:5173/ok', { allowLocalhost: true }).ok).toBe(true);
    expect(validateReturnUrl('https://user:pass@shop.example.com').ok).toBe(false);
    expect(validateReturnUrl('https://shop.example.com/thanks').ok).toBe(true);
  });

  it('resolves locales, RTL direction, exact decimals, and screen-reader address spelling', () => {
    expect(isRtlLocale('ar-EG')).toBe(true);
    expect(localeDirection('ar')).toBe('rtl');
    expect(localeDirection('en-US')).toBe('ltr');
    expect(resolveLocale({ browserLocales: ['fr-FR', 'ar-SA'] })).toBe('ar');
    expect(resolveLocale({ forced: 'en', saved: 'ar' })).toBe('en');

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
