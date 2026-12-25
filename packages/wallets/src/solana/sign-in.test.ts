import { describe, expect, it, vi } from 'vitest';
import { someBytes } from '../../test/bytes.ts';
import { signSolanaCaip122 } from './sign-in.ts';

describe('signing a text with a Solana wallet', () => {
  const SIGNATURE = someBytes(64);
  const connect = vi.fn();

  it.each([
    ['alone', SIGNATURE],
    ['in an object', { signature: SIGNATURE }],
  ])('gives the signature that the wallet returns %s', async (_form, answer) => {
    const signMessage = vi.fn(() => Promise.resolve(answer));

    const { signatureBase64 } = await signSolanaCaip122({ name: 'Phantom', connect, signMessage }, 'Hello');

    expect(signatureBase64).toBe(Buffer.from(SIGNATURE).toString('base64'));
    expect(signMessage).toHaveBeenCalledExactlyOnceWith(new TextEncoder().encode('Hello'));
  });

  it('fails when the wallet can not sign texts', async () => {
    await expect(signSolanaCaip122({ name: 'Ledger', connect }, 'Hello')).rejects.toThrow('Ledger');
  });
});
