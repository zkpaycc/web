import { describe, expect, it, vi } from 'vitest';
import { someBytes } from '../../test/bytes.ts';
import { solanaTestWallet } from '../../test/solana-wallet.ts';
import { signSolanaCaip122 } from './sign-in.ts';

describe('signing a text with a Solana wallet', () => {
  const connect = vi.fn();

  it('gives the signature in base64', async () => {
    const signature = someBytes(64);
    const signMessage = vi.fn(() => Promise.resolve({ signature }));

    const signed = await signSolanaCaip122(
      solanaTestWallet({ name: 'Phantom', connect, signMessage }),
      'Hello',
    );

    expect(signed).toEqual({ signatureBase64: Buffer.from(signature).toString('base64') });
    expect(signMessage).toHaveBeenCalledExactlyOnceWith(new TextEncoder().encode('Hello'));
  });

  it('fails when the wallet can not sign texts', async () => {
    await expect(
      signSolanaCaip122(solanaTestWallet({ name: 'Ledger', connect }), 'Hello'),
    ).rejects.toMatchObject({
      name: 'NotSentError',
      reason: 'unsupported',
    });
  });
});
