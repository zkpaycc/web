import { NotSentError, beforeSending } from '../errors.ts';
import {
  buildSolanaPayerTransferInstructions,
  type SolanaPayerTransferRequest,
  type SolanaWireInstruction,
} from './instructions.ts';
import { broadcastSignedSolanaTransaction, fetchSolanaLatestBlockhash } from './nodes.ts';
import { meansTheSame } from './signed-transaction.ts';
import { compileSolanaTransaction } from './transaction.ts';
import type { SolanaWalletAdapter, TransactionToSign } from './types.ts';

const PAYMENT_CHANGED =
  "Your wallet changed this payment, so this page didn't send it. Copy the address instead.";
const TRANSACTION_CHANGED = "Your wallet changed this transaction, so this page didn't send it.";

interface SendOptions {
  readonly wallet: SolanaWalletAdapter;
  readonly rpcUrl: string;
  readonly chain: string;
  readonly fetchFn?: typeof fetch;
}

interface Operation {
  readonly feePayer: string;
  readonly instructions: readonly SolanaWireInstruction[];
}

export function sendSolanaPayerTransfer({
  depositAddress,
  amountAtomic,
  referenceAddress,
  token,
  ...options
}: SendOptions & Omit<SolanaPayerTransferRequest, 'feePayer'>): Promise<string> {
  return signAndSend(options, PAYMENT_CHANGED, async () => {
    const { publicKey } = await options.wallet.connect();
    const feePayer = publicKey.toBase58();
    const transfer = { feePayer, depositAddress, amountAtomic, referenceAddress, ...(token && { token }) };
    return { feePayer, instructions: buildSolanaPayerTransferInstructions(transfer) };
  });
}

export function sendSolanaOperatorInstructions({
  feePayer,
  instructions,
  requireV0 = false,
  ...options
}: SendOptions & Operation & { readonly requireV0?: boolean }): Promise<string> {
  const { wallet } = options;
  return signAndSend(options, TRANSACTION_CHANGED, () => {
    if (requireV0 && versionFor(wallet) !== 0) {
      throw new NotSentError(
        'unsupported',
        `${wallet.name} does not advertise v0 transaction support. Use the zkpay-recover CLI command below.`,
      );
    }
    return { feePayer, instructions };
  });
}

async function signAndSend(
  options: SendOptions,
  changedText: string,
  prepare: () => Operation | Promise<Operation>,
): Promise<string> {
  const { wallet, rpcUrl, chain, fetchFn = globalThis.fetch } = options;
  const send = senderFor(options, changedText);
  const request = await beforeSending(async () => {
    const { feePayer, instructions } = await prepare();
    const { blockhash } = await fetchSolanaLatestBlockhash(rpcUrl, fetchFn);
    const transaction = compileSolanaTransaction({
      version: versionFor(wallet),
      feePayer,
      recentBlockhash: blockhash,
      instructions,
    });
    return { transaction, chain, address: feePayer };
  });
  return send(request);
}

/** Most wallets only sign, and the page sends. The others do both at once. */
function senderFor(
  { wallet, rpcUrl, fetchFn = globalThis.fetch }: SendOptions,
  changedText: string,
): (request: TransactionToSign) => Promise<string> {
  const { name, signTransaction, signAndSendTransaction } = wallet;
  if (signTransaction !== undefined) {
    return async (request) => {
      const signed = await beforeSending(async () => {
        const { signedTransaction } = await signTransaction(request);
        if (!meansTheSame(signedTransaction, request.transaction)) {
          throw new NotSentError('changed', changedText);
        }
        return signedTransaction;
      });
      return broadcastSignedSolanaTransaction(rpcUrl, signed, fetchFn);
    };
  }
  if (signAndSendTransaction !== undefined) {
    return async (request) => (await signAndSendTransaction(request)).signature;
  }
  throw new NotSentError('unsupported', `${name} does not support Solana transaction signing`);
}

function versionFor({ supportedTransactionVersions }: SolanaWalletAdapter): 'legacy' | 0 {
  return supportedTransactionVersions?.includes(0) === true ? 0 : 'legacy';
}
