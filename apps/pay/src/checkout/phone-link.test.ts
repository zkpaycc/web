import { describe, expect, it } from 'vitest';
import { isMobileBrowser, phoneCheckoutUrlFor } from './phone-link.ts';

describe('phoneCheckoutUrlFor', () => {
  it('builds canonical lowercase URLs for hosted checkout', () => {
    expect(
      phoneCheckoutUrlFor(
        'ZKPAY1QGQSZQCP',
        { protocol: 'https:', origin: 'https://PAY.ZKPAY.CC', pathname: '/P/ZKPAY1QGQSZQCP' },
        true,
      ),
    ).toBe('https://pay.zkpay.cc/p/zkpay1qgqszqcp');
  });

  it('builds lowercase fragment routes for mirrors and hides on file: mirrors', () => {
    expect(
      phoneCheckoutUrlFor(
        'ZKPAY1ABC',
        { protocol: 'https:', origin: 'https://IPFS.EXAMPLE', pathname: '/ipfs/bafy/' },
        false,
      ),
    ).toBe('https://ipfs.example/ipfs/bafy/#/p/zkpay1abc');

    expect(
      phoneCheckoutUrlFor('zkpay1abc', { protocol: 'file:', origin: 'null', pathname: '/index.html' }, false),
    ).toBeUndefined();
  });
});

describe('isMobileBrowser', () => {
  it('detects mobile and iPadOS user agents without matching desktop browsers', () => {
    expect(isMobileBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15')).toBe(
      true,
    );
    expect(isMobileBrowser('Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/135.0.0.0 Mobile Safari/537.36')).toBe(
      true,
    );
    expect(isMobileBrowser('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/18.0 Safari/605.1.15', 5)).toBe(
      true,
    );
    expect(isMobileBrowser('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/135.0.0.0 Safari/537.36', 0)).toBe(
      false,
    );
  });
});
