import { buildSolanaPayerTransferInstructions, type SolanaWireInstruction } from './instructions.ts';
import { broadcastSignedSolanaTransaction, fetchSolanaLatestBlockhash } from './nodes.ts';
import { verifySignedSolanaTransferTransaction } from './signed-transaction.ts';
import { compileSolanaTransaction } from './transaction.ts';
import type { SolanaWalletAdapter } from './types.ts';

/**
 * Signs and submits a Solana payer transfer (`PAY-11`):
 * - Uses `solana:signTransaction` + semantic instruction verification + RPC broadcast when available
 * - Falls back to `solana:signAndSendTransaction` when a wallet exposes only that feature.
 */
export async function sendSolanaPayerTransfer(params: {
  readonly wallet: SolanaWalletAdapter;
  readonly rpcUrl: string;
  readonly chain: string;
  readonly depositAddress: string;
  readonly amountAtomic: bigint;
  readonly referenceAddress: string;
  readonly token?: {
    readonly mint: string;
    readonly tokenProgramId: string;
    readonly decimals: number;
  };
  readonly fetchFn?: typeof fetch;
}): Promise<string> {
  const fetchFn = params.fetchFn ?? globalThis.fetch;
  const { publicKey } = await params.wallet.connect();
  const feePayer = publicKey.toBase58();
  const { blockhash } = await fetchSolanaLatestBlockhash(params.rpcUrl, fetchFn);
  const { instructions, depositAta } = buildSolanaPayerTransferInstructions({
    feePayer,
    depositAddress: params.depositAddress,
    amountAtomic: params.amountAtomic,
    referenceAddress: params.referenceAddress,
    ...(params.token !== undefined ? { token: params.token } : {}),
  });

  const version: 'legacy' | 0 =
    params.wallet.supportedTransactionVersions?.includes(0) === true ? 0 : 'legacy';
  const unsignedBytes = compileSolanaTransaction({
    version,
    feePayer,
    recentBlockhash: blockhash,
    instructions,
  });

  if (typeof params.wallet.signTransaction === 'function') {
    const { signedTransaction } = await params.wallet.signTransaction({
      transaction: unsignedBytes,
      chain: params.chain,
    });
    verifySignedSolanaTransferTransaction(signedTransaction, {
      depositAddress: params.depositAddress,
      amountAtomic: params.amountAtomic,
      referenceAddress: params.referenceAddress,
      ...(params.token !== undefined && depositAta !== undefined
        ? { token: { ...params.token, depositAta } }
        : {}),
    });
    return await broadcastSignedSolanaTransaction(params.rpcUrl, signedTransaction, fetchFn);
  }

  if (typeof params.wallet.signAndSendTransaction === 'function') {
    const { signature } = await params.wallet.signAndSendTransaction({
      transaction: unsignedBytes,
      chain: params.chain,
    });
    return signature;
  }

  throw new Error(`${params.wallet.name} does not support Solana transaction signing`);
}

/**
 * Signs and submits Solana Forward (`sweep_native` / `sweep_token`) or deposit ATA creation
 * instructions as a v0 transaction (`EXP-04`).
 */
export async function sendSolanaOperatorInstructions(params: {
  readonly wallet: SolanaWalletAdapter;
  readonly rpcUrl: string;
  readonly chain: string;
  readonly feePayer: string;
  readonly instructions: readonly SolanaWireInstruction[];
  readonly requireV0?: boolean;
  readonly fetchFn?: typeof fetch;
}): Promise<string> {
  const fetchFn = params.fetchFn ?? globalThis.fetch;
  const supportsV0 = params.wallet.supportedTransactionVersions?.includes(0) === true;
  if (params.requireV0 === true && !supportsV0) {
    throw new Error(
      `${params.wallet.name} does not advertise v0 transaction support. Use the zkpay-recover CLI command below.`,
    );
  }
  const { blockhash } = await fetchSolanaLatestBlockhash(params.rpcUrl, fetchFn);
  const unsignedBytes = compileSolanaTransaction({
    version: supportsV0 ? 0 : 'legacy',
    feePayer: params.feePayer,
    recentBlockhash: blockhash,
    instructions: params.instructions,
  });

  if (typeof params.wallet.signTransaction === 'function') {
    const { signedTransaction } = await params.wallet.signTransaction({
      transaction: unsignedBytes,
      chain: params.chain,
    });
    return await broadcastSignedSolanaTransaction(params.rpcUrl, signedTransaction, fetchFn);
  }

  if (typeof params.wallet.signAndSendTransaction === 'function') {
    const { signature } = await params.wallet.signAndSendTransaction({
      transaction: unsignedBytes,
      chain: params.chain,
    });
    return signature;
  }

  throw new Error(`${params.wallet.name} does not support Solana transaction signing`);
}
