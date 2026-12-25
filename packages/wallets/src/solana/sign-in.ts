import { encodeBase58 } from './base58.ts';
import { encodeBase64 } from './base64.ts';
import type { SolanaWalletAdapter } from './types.ts';

export async function signSolanaCaip122(
  wallet: SolanaWalletAdapter,
  message: string,
): Promise<{
  readonly signatureBytes: Uint8Array;
  readonly signatureBase58: string;
  readonly signatureBase64: string;
}> {
  if (typeof wallet.signMessage !== 'function') {
    throw new Error(`${wallet.name} does not support off-chain message signing`);
  }
  const encoded = new TextEncoder().encode(message);
  const res = await wallet.signMessage(encoded);
  const sigBytes = res instanceof Uint8Array ? res : res.signature;
  return {
    signatureBytes: sigBytes,
    signatureBase58: encodeBase58(sigBytes),
    signatureBase64: encodeBase64(sigBytes),
  };
}
