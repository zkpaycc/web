import { NotSentError } from '../errors.ts';
import { encodeBase64 } from './base64.ts';
import type { SolanaWalletAdapter } from './types.ts';

export async function signSolanaCaip122(
  wallet: SolanaWalletAdapter,
  message: string,
): Promise<{ readonly signatureBase64: string }> {
  if (wallet.signMessage === undefined) {
    throw new NotSentError('unsupported', `${wallet.name} does not support off-chain message signing`);
  }
  const { signature } = await wallet.signMessage(new TextEncoder().encode(message));
  return { signatureBase64: encodeBase64(signature) };
}
