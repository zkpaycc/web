import { describe, expect, it } from 'vitest';
import { isMobileBrowser, phoneCheckoutUrlFor } from './phone-link.ts';

describe('phoneCheckoutUrlFor', () => {
  it('builds uppercase alphanumeric URLs for hosted checkout', () => {
    expect(
      phoneCheckoutUrlFor(
        'zkpay1qgqszqcp',
        { protocol: 'https:', origin: 'https://pay.zkpay.cc', pathname: '/p/zkpay1qgqszqcp' },
        true,
      ),
    ).toBe('HTTPS://PAY.ZKPAY.CC/P/ZKPAY1QGQSZQCP');
  });

  it('builds fragment routes for mirrors and hides on file: mirrors', () => {
    expect(
      phoneCheckoutUrlFor(
        'zkpay1abc',
        { protocol: 'https:', origin: 'https://ipfs.example', pathname: '/ipfs/bafy/' },
        false,
      ),
    ).toBe('https://ipfs.example/ipfs/bafy/#/p/zkpay1abc');

    expect(
      phoneCheckoutUrlFor('zkpay1abc', { protocol: 'file:', origin: 'null', pathname: '/index.html' }, false),
    ).toBeUndefined();
  });
});

describe('isMobileBrowser', () => {
  it('detects mobile user agents without matching desktop browsers', () => {
    expect(isMobileBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15')).toBe(
      true,
    );
    expect(isMobileBrowser('Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/135.0.0.0 Mobile Safari/537.36')).toBe(
      true,
    );
    expect(isMobileBrowser('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/135.0.0.0 Safari/537.36')).toBe(
      false,
    );
  });
});
