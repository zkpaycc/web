import { describe, expect, it } from 'vitest';
import { buildCaip122Message } from './sign-in-text.ts';

describe('the text to sign in with a Solana or Sui wallet', () => {
  const FACTS = {
    domain: 'app.zkpay.cc',
    address: '7WxExampleAddress',
    uri: 'https://app.zkpay.cc',
    chainId: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp',
    nonce: 'abc123456789',
    issuedAt: new Date('2026-12-26T00:00:00.000Z'),
  };

  it('says who signs in where', () => {
    expect(buildCaip122Message(FACTS)).toBe(
      [
        'app.zkpay.cc wants you to sign in with your account:',
        '7WxExampleAddress',
        '',
        'URI: https://app.zkpay.cc',
        'Version: 1',
        'Chain ID: solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp',
        'Nonce: abc123456789',
        'Issued At: 2026-12-26T00:00:00.000Z',
      ].join('\n'),
    );
  });

  it('can say what the signature is for', () => {
    expect(buildCaip122Message({ ...FACTS, statement: 'Sign in to zkpay' })).toContain(
      '7WxExampleAddress\n\nSign in to zkpay\n\nURI:',
    );
  });
});
