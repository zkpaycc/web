import { describe, expect, it } from 'vitest';
import {
  ALLOWED_BROWSE_HOSTS,
  ALLOWED_LINK_SCHEMES,
  assertAllowedBrowseUrl,
  isAllowedPaymentScheme,
} from './allowlist.ts';

describe('isAllowedPaymentScheme', () => {
  it('accepts only the allowlisted chain payment schemes', () => {
    for (const scheme of ALLOWED_LINK_SCHEMES) {
      expect(isAllowedPaymentScheme(`${scheme}0xabc`)).toBe(true);
    }
    expect(isAllowedPaymentScheme('ton://transfer/UQabc')).toBe(false);
    expect(isAllowedPaymentScheme('https://pay.zkpay.cc/p/zkpay1abc')).toBe(false);
    expect(isAllowedPaymentScheme('javascript:alert(1)')).toBe(false);
    expect(isAllowedPaymentScheme('data:text/html,hi')).toBe(false);
    expect(isAllowedPaymentScheme('ethereum:0xabc\nignored')).toBe(false);
    expect(isAllowedPaymentScheme('not a url')).toBe(false);
  });
});

describe('assertAllowedBrowseUrl', () => {
  it('accepts exact allowlisted https hosts without credentials or custom ports', () => {
    for (const host of ALLOWED_BROWSE_HOSTS) {
      expect(assertAllowedBrowseUrl(`https://${host}/dapp`, host)).toBe(`https://${host}/dapp`);
    }
  });

  it('rejects every unsafe or mismatched browse URL', () => {
    expect(() => assertAllowedBrowseUrl('http://link.metamask.io/dapp/pay.zkpay.cc')).toThrow(RangeError);
    expect(() => assertAllowedBrowseUrl('javascript:alert(1)')).toThrow(RangeError);
    expect(() => assertAllowedBrowseUrl('data:text/html,x')).toThrow(RangeError);
    expect(() => assertAllowedBrowseUrl('https://user:pass@link.metamask.io/dapp/pay.zkpay.cc')).toThrow(
      RangeError,
    );
    expect(() => assertAllowedBrowseUrl('https://link.metamask.io:8443/dapp/pay.zkpay.cc')).toThrow(
      RangeError,
    );
    expect(() => assertAllowedBrowseUrl('https://evil.link.metamask.io/dapp/pay.zkpay.cc')).toThrow(
      RangeError,
    );
    expect(() => assertAllowedBrowseUrl('https://link.metamask.io.evil.test/dapp/pay.zkpay.cc')).toThrow(
      RangeError,
    );
    expect(() => assertAllowedBrowseUrl('https://evil.test/dapp/pay.zkpay.cc')).toThrow(RangeError);
    expect(() => assertAllowedBrowseUrl('https://link.metamask.io/dapp/pay.zkpay.cc\r\n')).toThrow(
      RangeError,
    );
    expect(() => assertAllowedBrowseUrl('https://link.metamask.io/dapp/pay.zkpay.cc', 'go.cb-w.com')).toThrow(
      RangeError,
    );
    expect(() => assertAllowedBrowseUrl('not a url')).toThrow(RangeError);
  });
});
