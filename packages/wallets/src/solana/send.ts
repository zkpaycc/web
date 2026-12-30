import type { DecodedId, VerifiedAnchor } from '@zkpay/core';
import type { PaymentRefusalReason, PaymentRefusedError } from '@zkpay/sdk';
import { createSolanaRpcReader } from '@zkpay/sdk/solana';
import type { SolanaExecutionMode, SolanaPaymentPlan } from '@zkpay/sdk/solana/pay';
import { NotSentError, beforeSending, fieldOf, messageOf, type NotSentReason } from '../errors.ts';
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

const REASON_OF_REFUSAL: Readonly<Record<PaymentRefusalReason, NotSentReason>> = {
  insufficient_funds: 'not-enough',
  amount_too_small: 'too-small',
  destination_frozen: 'recipient-frozen',
  unknown_token: 'refused',
  other: 'refused',
};

interface SendOptions extends RpcNodes {
  readonly wallet: SolanaWalletAdapter;
  readonly testnet: boolean;
  /** The transaction goes out once this resolves. A wallet that sends by itself never calls it. */
  readonly onSigned?: (signed: SignedSolanaTransaction) => void | Promise<void>;
}

interface Operation {
  readonly feePayer: string;
  readonly instructions: readonly SolanaWireInstruction[];
}

interface OperationSteps {
  readonly openAccount: () => string | Promise<string>;
  /** Gets the nodes in the order in which to ask them. */
  readonly plan: (
    feePayer: string,
    nodes: RpcNodeList,
  ) => Operation['instructions'] | Promise<Operation['instructions']>;
}

/** With a wallet that sends by itself, this resolves before the network has confirmed the payment. */
export function sendSolanaPayerTransfer({
  depositAddress,
  amountAtomic,
  referenceAddress,
  token,
  ...options
}: SendOptions & Omit<SolanaPayerTransferRequest, 'feePayer'>): Promise<string> {
  const transfer = { depositAddress, amountAtomic, referenceAddress, ...(token && { token }) };
  return signAndSend(options, PAYMENT_CHANGED, {
    openAccount: () => connect(options.wallet),
    plan: (feePayer) => buildSolanaPayerTransferInstructions({ feePayer, ...transfer }),
  });
}

interface PaymentThroughZkpay {
  readonly id: DecodedId;
  readonly anchor: VerifiedAnchor;
  readonly amountAtomic: bigint;
}

export async function sendSolanaAtomicOrPlainPayment({
  id,
  anchor,
  amountAtomic,
  onExecutionMode,
  ...options
}: SendOptions &
  PaymentThroughZkpay & {
    /** Called before the wallet opens. */
    readonly onExecutionMode?: (mode: SolanaExecutionMode) => void;
  }): Promise<{ readonly signature: string; readonly executionMode: SolanaExecutionMode }> {
  let executionMode: SolanaExecutionMode = 'direct-settle';
  const signature = await signAndSend(options, PAYMENT_CHANGED, {
    openAccount: () => connect(options.wallet),
    plan: async (payer, nodes) => {
      const payment = await planPayment(payer, { id, anchor, amountAtomic }, nodes);
      ({ executionMode } = payment);
      onExecutionMode?.(executionMode);
      return payment.wireSpecs.map(kitInstructionToWire);
    },
  });
  return { signature, executionMode };
}

async function connect(wallet: SolanaWalletAdapter): Promise<string> {
  const { publicKey } = await wallet.connect();
  return publicKey.toBase58();
}

async function planPayment(
  payer: string,
  { id, anchor, amountAtomic: amount }: PaymentThroughZkpay,
  nodes: RpcNodeList,
): Promise<SolanaPaymentPlan> {
  const { prepareSolanaPayment } = await import('@zkpay/sdk/solana/pay');
  const rpc = createSolanaRpcReader(
    nodes.map(({ rpcUrl }) => rpcUrl),
    { fetch: nodes[0].fetchFn },
  );
  try {
    return await prepareSolanaPayment({ id, anchor, payer, amount, rpc });
  } catch (error: unknown) {
    throw new NotSentError(reasonOf(error), messageOf(error), { cause: error });
  }
}

/** Of an error of `@zkpay/sdk`. */
function reasonOf(error: unknown): NotSentReason {
  switch (fieldOf(error, 'code')) {
    case 'PAYMENT_REFUSED':
      return REASON_OF_REFUSAL[(error as PaymentRefusedError).reason];
    case 'RPC':
    case 'TRANSPORT':
      return 'no-node';
    default:
      return 'other';
  }
}

export async function sendSolanaOperatorInstructions({
  feePayer,
  instructions,
  requireV0 = false,
  ...options
}: SendOptions & Operation & { readonly requireV0?: boolean }): Promise<string> {
  const { wallet } = options;
  if (requireV0 && versionFor(wallet) !== 0) {
    throw new NotSentError(
      'unsupported',
      `${wallet.name} does not advertise v0 transaction support. Use the zkpay-recover CLI command below.`,
    );
  }
  return signAndSend(options, TRANSACTION_CHANGED, {
    openAccount: () => feePayer,
    plan: () => instructions,
  });
}

async function signAndSend(
  options: SendOptions,
  changedText: string,
  { openAccount, plan }: OperationSteps,
): Promise<string> {
  const { wallet, testnet } = options;
  const chain = testnet ? 'solana:devnet' : 'solana:mainnet';
  const send = senderFor(options, changedText);
  const prepared = await beforeSending(async () => {
    const feePayer = await openAccount();
    const { blockhash: recentBlockhash, ...rest } = await fetchRecentBlockhash(nodesOf(options));
    const instructions = await plan(feePayer, rest.nodes);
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

/** Only a wallet that hands the signed transaction back lets the page check it before it goes out. */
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
