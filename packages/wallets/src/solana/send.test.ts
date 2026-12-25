import { TOKEN_PROGRAM_ID } from '@zkpay/sdk/solana';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { keyOf, someBytes } from '../../test/bytes.ts';
import { solanaTestNodes, type NodeAnswers, type SolanaTestNode } from '../../test/solana-node.ts';
import { encodeBase58 } from './base58.ts';
import { decodeBase64, encodeBase64 } from './base64.ts';
import {
  buildComputeUnitLimitInstruction,
  buildCreateAtaIdempotentInstruction,
  type SolanaWireInstruction,
} from './instructions.ts';
import { sendSolanaOperatorInstructions, sendSolanaPayerTransfer } from './send.ts';
import {
  compileSolanaTransaction,
  decodeSolanaTransaction,
  type DecodedSolanaWireTransaction,
} from './transaction.ts';
import type { SolanaWalletAdapter } from './types.ts';

const PAYER = keyOf(1);
const BLOCKHASH = keyOf(9);
const SIGNATURE = someBytes(64);
const PAYMENT = {
  rpcUrl: 'https://node.example.test',
  chain: 'solana:mainnet',
  depositAddress: keyOf(2),
  amountAtomic: 25_000_000n,
  referenceAddress: keyOf(3),
  token: { mint: keyOf(4), tokenProgramId: TOKEN_PROGRAM_ID, decimals: 6 },
};

const HEALTHY_NODE: NodeAnswers = {
  getLatestBlockhash: () => ({ context: { slot: 100 }, value: { blockhash: BLOCKHASH, lastValidBlockHeight: 250 } }),
  sendTransaction: () => encodeBase58(SIGNATURE),
  getEpochInfo: () => ({ absoluteSlot: 101, blockHeight: 101 }),
  getSignatureStatuses: () => ({ context: { slot: 102 }, value: [{ err: null, confirmationStatus: 'confirmed' }] }),
};

/** Puts the signature where a wallet puts it: right after the byte that counts the signatures. */
function withSignature(transaction: Uint8Array): Uint8Array {
  const signed = transaction.slice();
  signed.set(SIGNATURE, 1);
  return signed;
}

type ChangeInstructions = (instructions: readonly SolanaWireInstruction[]) => readonly SolanaWireInstruction[];

/** A wallet that signs something else than it was given. */
function signed(transaction: Uint8Array, change: ChangeInstructions = (same) => same): Uint8Array {
  const { version, recentBlockhash, instructions } = decodeSolanaTransaction(transaction);
  return withSignature(
    compileSolanaTransaction({ version, feePayer: PAYER, recentBlockhash, instructions: change(instructions) }),
  );
}

function firstSent({ callsTo }: SolanaTestNode): DecodedSolanaWireTransaction {
  const [bytes] = callsTo('sendTransaction')[0]?.params ?? [];
  return decodeSolanaTransaction(decodeBase64(bytes as string));
}

function walletWith(abilities: Partial<SolanaWalletAdapter>): SolanaWalletAdapter {
  return {
    name: 'Phantom',
    supportedTransactionVersions: ['legacy', 0],
    connect: () => Promise.resolve({ publicKey: { toBase58: () => PAYER } }),
    ...abilities,
  };
}

function signingWallet(change?: ChangeInstructions): SolanaWalletAdapter {
  return walletWith({
    signTransaction: ({ transaction }) => Promise.resolve({ signedTransaction: signed(transaction, change) }),
  });
}

describe('sending a payment from a Solana wallet', () => {
  let node: SolanaTestNode;

  beforeEach(() => {
    node = solanaTestNodes(() => HEALTHY_NODE);
  });

  function pay(wallet: SolanaWalletAdapter): Promise<string> {
    return sendSolanaPayerTransfer({ ...PAYMENT, wallet, fetchFn: node.fetchFn });
  }

  it('sends what the wallet has signed', async () => {
    const signTransaction = vi.fn<NonNullable<SolanaWalletAdapter['signTransaction']>>(({ transaction }) =>
      Promise.resolve({ signedTransaction: withSignature(transaction) }),
    );

    expect(await pay(walletWith({ signTransaction }))).toBe(encodeBase58(SIGNATURE));

    const [request] = signTransaction.mock.calls[0] ?? [];
    expect(request).toMatchObject({ chain: 'solana:mainnet' });
    const [bytes] = node.callsTo('sendTransaction')[0]?.params ?? [];
    expect(bytes).toBe(encodeBase64(withSignature(request?.transaction ?? new Uint8Array())));
  });

  it.each([
    [['legacy', 0], 0],
    [['legacy'], 'legacy'],
    [[], 'legacy'],
  ] as const)('writes a transaction that a wallet for %j can read', async (supportedTransactionVersions, version) => {
    await pay({ ...signingWallet(), supportedTransactionVersions });

    expect(firstSent(node)).toMatchObject({ version, recentBlockhash: BLOCKHASH });
  });

  it('leaves the sending to a wallet that can not only sign', async () => {
    const signAndSendTransaction = vi.fn(() => Promise.resolve({ signature: 'SentByTheWallet' }));

    expect(await pay(walletWith({ signAndSendTransaction }))).toBe('SentByTheWallet');
    expect(node.callsTo('sendTransaction')).toEqual([]);
  });

  it('fails with a wallet that can do neither', async () => {
    await expect(pay(walletWith({}))).rejects.toThrow('Phantom');
  });

  it('lets the wallet set its own compute budget', async () => {
    const wallet = signingWallet((instructions) => [
      buildComputeUnitLimitInstruction(250_000),
      ...instructions.slice(1),
    ]);

    expect(await pay(wallet)).toBe(encodeBase58(SIGNATURE));
  });

  it('sends nothing when the wallet has signed a transfer to someone else', async () => {
    const wallet = signingWallet((instructions) => {
      const [transfer] = instructions.slice(-1);
      if (transfer === undefined) throw new Error('The transfer is missing');
      const accounts = transfer.accounts.with(2, { address: keyOf(66), isSigner: false, isWritable: true });
      return [...instructions.slice(0, -1), { ...transfer, accounts }];
    });

    await expect(pay(wallet)).rejects.toThrow('Your wallet changed this payment');
    expect(node.callsTo('sendTransaction')).toEqual([]);
  });
});

describe('sending other instructions from a Solana wallet', () => {
  const { rpcUrl, chain } = PAYMENT;
  const instructions = [
    buildCreateAtaIdempotentInstruction({
      payer: PAYER,
      ata: keyOf(5),
      owner: keyOf(2),
      mint: keyOf(4),
      tokenProgramId: TOKEN_PROGRAM_ID,
    }),
  ];

  it('sends them as they are', async () => {
    const node = solanaTestNodes(() => HEALTHY_NODE);
    const request = { wallet: signingWallet(), rpcUrl, chain, feePayer: PAYER, instructions };

    expect(await sendSolanaOperatorInstructions({ ...request, fetchFn: node.fetchFn })).toBe(encodeBase58(SIGNATURE));

    expect(firstSent(node).instructions).toEqual(instructions);
  });

  it('asks nothing of a wallet that can not sign the version they need', async () => {
    const { fetchFn, calls } = solanaTestNodes(() => HEALTHY_NODE);
    const wallet = { ...signingWallet(), supportedTransactionVersions: ['legacy'] as const };
    const request = { wallet, rpcUrl, chain, feePayer: PAYER, instructions, requireV0: true, fetchFn };

    await expect(sendSolanaOperatorInstructions(request)).rejects.toThrow('does not advertise v0');
    expect(calls).toEqual([]);
  });
});
