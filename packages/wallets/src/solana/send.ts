import type { DecodedId, VerifiedAnchor } from '@zkpay/core';
import type { SolanaExecutionMode } from '@zkpay/sdk/solana/pay';
import { NotSentError, beforeSending } from '../errors.ts';
import { nodesOf, type RpcNodeList, type RpcNodes } from '../rpc-nodes.ts';
import { encodeBase64 } from './base64.ts';
import { deliverSolanaTransaction, type SignedSolanaTransaction } from './delivery.ts';
import {
  buildSolanaPayerTransferInstructions,
  kitInstructionToWire,
  type SolanaPayerTransferRequest,
  type SolanaWireInstruction,
} from './instructions.ts';
import { fetchRecentBlockhash } from './nodes.ts';
import { meansTheSame, signatureOf } from './signed-transaction.ts';
import { compileSolanaTransaction } from './transaction.ts';
import type { SolanaWalletAdapter, TransactionToSign } from './types.ts';

const PAYMENT_CHANGED =
  "Your wallet changed this payment, so this page didn't send it. Copy the address instead.";
const TRANSACTION_CHANGED = "Your wallet changed this transaction, so this page didn't send it.";

interface SendOptions extends RpcNodes {
  readonly wallet: SolanaWalletAdapter;
  readonly testnet: boolean;
  /**
   * Gets the signed transaction before it goes out, and holds it back until its promise resolves. Whoever keeps
   * it can go on with `resumeSolanaTransaction` later. A wallet that sends by itself hands nothing out.
   */
  readonly onSigned?: (signed: SignedSolanaTransaction) => void | Promise<void>;
}

interface Operation {
  readonly feePayer: string;
  readonly instructions: readonly SolanaWireInstruction[];
}

/**
 * Resolves with the signature once the network has confirmed the payment, or as soon as a wallet that sends by
 * itself has named it.
 */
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

export async function sendSolanaAtomicOrPlainPayment({
  id,
  anchor,
  amountAtomic,
  mintDecimals,
  priorDepositBalance,
  ...options
}: SendOptions & {
  readonly id: DecodedId;
  readonly anchor: VerifiedAnchor;
  readonly amountAtomic: bigint;
  readonly mintDecimals?: number;
  readonly priorDepositBalance?: bigint;
}): Promise<{ readonly signature: string; readonly executionMode: SolanaExecutionMode }> {
  let executionMode: SolanaExecutionMode = 'direct-settle';
  const signature = await signAndSend(options, PAYMENT_CHANGED, async () => {
    const { publicKey } = await options.wallet.connect();
    const payer = publicKey.toBase58();
    const { prepareSolanaPayment } = await import('@zkpay/sdk/solana/pay');
    const plan = await prepareSolanaPayment({
      id,
      anchor,
      payer,
      amount: amountAtomic,
      ...(mintDecimals === undefined ? {} : { mintDecimals }),
      ...(priorDepositBalance === undefined ? {} : { priorDepositBalance }),
    });
    executionMode = plan.executionMode;
    return { feePayer: payer, instructions: plan.wireSpecs.map(kitInstructionToWire) };
  });
  return { signature, executionMode };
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
  const { wallet, testnet } = options;
  const chain = testnet ? 'solana:devnet' : 'solana:mainnet';
  const send = senderFor(options, changedText);
  const prepared = await beforeSending(async () => {
    const { feePayer, instructions } = await prepare();
    const { blockhash: recentBlockhash, ...rest } = await fetchRecentBlockhash(nodesOf(options));
    const version = versionFor(wallet);
    const transaction = compileSolanaTransaction({ version, feePayer, recentBlockhash, instructions });
    return { ...rest, request: { transaction, chain, address: feePayer } };
  });
  return send(prepared);
}

interface PreparedTransaction {
  readonly request: TransactionToSign;
  readonly lastValidBlockHeight: number;
  readonly nodes: RpcNodeList;
}

/** Prefers to send by itself, because only then the page can check first what the wallet has signed. */
function senderFor(
  { wallet, onSigned }: SendOptions,
  changedText: string,
): (prepared: PreparedTransaction) => Promise<string> {
  const { name, signTransaction, signAndSendTransaction } = wallet;
  if (signTransaction !== undefined) {
    return async ({ request, lastValidBlockHeight, nodes }) => {
      const signed = await beforeSending(async () => {
        const { signedTransaction } = await signTransaction(request);
        if (!meansTheSame(signedTransaction, request.transaction)) {
          throw new NotSentError('changed', changedText);
        }
        const signature = signatureOf(signedTransaction);
        const noted = { signature, transaction: encodeBase64(signedTransaction), lastValidBlockHeight };
        await onSigned?.(noted);
        return noted;
      });
      return deliverSolanaTransaction(signed, nodes);
    };
  }
  if (signAndSendTransaction !== undefined) {
    return async ({ request }) => (await signAndSendTransaction(request)).signature;
  }
  throw new NotSentError('unsupported', `${name} does not support Solana transaction signing`);
}

function versionFor({ supportedTransactionVersions }: SolanaWalletAdapter): 'legacy' | 0 {
  return supportedTransactionVersions?.includes(0) === true ? 0 : 'legacy';
}
