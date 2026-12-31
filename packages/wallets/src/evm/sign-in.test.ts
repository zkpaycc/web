import { stringToHex } from 'viem';
import { parseSiweMessage } from 'viem/siwe';
import { describe, expect, it } from 'vitest';
import { evmTestWallet } from '../../test/evm-wallet.ts';
import { buildEvmSiweMessage, signEvmPersonalMessage } from './sign-in.ts';

const ADDRESS = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266';

describe('the text to sign in with an EVM wallet', () => {
  it('says who signs in where', () => {
    const issuedAt = new Date('2026-12-26T00:00:00.000Z');

    const text = buildEvmSiweMessage({
      domain: 'app.zkpay.cc',
      address: ADDRESS,
      uri: 'https://app.zkpay.cc/signin',
      chainId: 8453,
      nonce: 'abc123456789',
      statement: 'Sign in to zkpay',
      issuedAt,
    });

    expect(parseSiweMessage(text)).toEqual({
      scheme: 'https',
      domain: 'app.zkpay.cc',
      address: ADDRESS,
      statement: 'Sign in to zkpay',
      uri: 'https://app.zkpay.cc/signin',
      version: '1',
      chainId: 8453,
      nonce: 'abc123456789',
      issuedAt,
    });
  });
});

describe('signing a text with an EVM wallet', () => {
  it('hands the wallet the text and the account', async () => {
    const wallet = evmTestWallet({
      answers: { personal_sign: ([text, account]) => `${String(text)} by ${String(account)}` },
    });

    expect(await signEvmPersonalMessage(wallet, ADDRESS, stringToHex('Hello'))).toBe(
      `0x48656c6c6f by ${ADDRESS}`,
    );
  });

  it('tells when the user says no', async () => {
    const personal_sign = (): never => {
      throw Object.assign(new Error('User denied message signature.'), { code: 4001 });
    };

    await expect(
      signEvmPersonalMessage(evmTestWallet({ answers: { personal_sign } }), ADDRESS, '0x'),
    ).rejects.toMatchObject({ name: 'NotSentError', reason: 'declined', code: 4001 });
  });

  it('refreshes permissions once on MetaMask Mobile -32602 when the same account is re-permitted', async () => {
    let calls = 0;
    const wallet = evmTestWallet({
      accounts: [ADDRESS.toLowerCase()],
      answers: {
        wallet_revokePermissions: () => null,
        personal_sign: () => {
          calls += 1;
          if (calls === 1) {
            throw Object.assign(new Error('Invalid parameters: must provide an Ethereum address.'), {
              code: -32602,
            });
          }
          return '0xsig';
        },
      },
    });

    expect(await signEvmPersonalMessage(wallet, ADDRESS, '0x6869')).toBe('0xsig');
    expect(calls).toBe(2);
    expect(wallet.asked).toContain('wallet_revokePermissions');
  });

  it('refuses to sign if permission refresh returns a different account', async () => {
    const wallet = evmTestWallet({
      accounts: ['0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC'],
      answers: {
        wallet_revokePermissions: () => null,
        personal_sign: () => {
          throw Object.assign(new Error('Invalid parameters: must provide an Ethereum address.'), {
            code: -32602,
          });
        },
      },
    });

    await expect(signEvmPersonalMessage(wallet, ADDRESS, '0x6869')).rejects.toMatchObject({
      name: 'NotSentError',
      reason: 'no-account',
    });
  });
});
