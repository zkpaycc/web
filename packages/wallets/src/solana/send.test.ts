import { decodeId } from '@zkpay/core';
import { getSnapshot } from '@zkpay/registry';
import { anchorFromRegistry, mintId } from '@zkpay/sdk/mint';
import { SYSTEM_PROGRAM_ID, TOKEN_PROGRAM_ID } from '@zkpay/chains/solana';
import { getCreateAssociatedTokenIdempotentInstruction } from '@zkpay/chains/solana/sweep';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { keyOf, someBytes } from '../../test/bytes.ts';
import { BLOCKHASH, CONFIRMED, LAST_VALID_BLOCK_HEIGHT, chainAt } from '../../test/solana-chain.ts';
import {
  NodeProblem,
  solanaTestNodes,
  type NodeAnswers,
  type SolanaTestNode,
} from '../../test/solana-node.ts';
import {
  PAYER,
  SIGNATURE,
  rewritten,
  signingWallet,
  solanaTestWallet,
  withSignature,
  type Rewrite,
} from '../../test/solana-wallet.ts';
import { encodeBase58 } from './base58.ts';
import { encodeBase64 } from './base64.ts';
import type { SignedSolanaTransaction } from './delivery.ts';
import {
  COMPUTE_BUDGET_PROGRAM_ID,
  kitInstructionToWire,
  type SolanaAccountMeta,
  type SolanaWireInstruction,
} from './instructions.ts';
import { sendSolanaAtomicOrPlainPayment, sendSolanaOperatorInstructions } from './send.ts';
import { decodeSolanaTransaction, type SignedTransaction } from './transaction.ts';
import type { SolanaWalletAdapter } from './types.ts';

const setComputeBudget = (...data: readonly number[]): SolanaWireInstruction => ({
  programId: COMPUTE_BUDGET_PROGRAM_ID,
  accounts: [],
  data: Uint8Array.from(data),
});

const [ATA, MINT] = [keyOf(3), keyOf(4)];
const TRANSFER = {
  rpcUrl: 'https://node.example.test',
  testnet: false,
  feePayer: PAYER,
  instructions: [
    setComputeBudget(2, 192, 212, 1, 0),
    setComputeBudget(3, 0, 0, 0, 0, 0, 0, 0, 0),
    kitInstructionToWire(
      getCreateAssociatedTokenIdempotentInstruction({
        payer: PAYER as Parameters<typeof getCreateAssociatedTokenIdempotentInstruction>[0]['payer'],
        ata: ATA as Parameters<typeof getCreateAssociatedTokenIdempotentInstruction>[0]['ata'],
        owner: keyOf(2) as Parameters<typeof getCreateAssociatedTokenIdempotentInstruction>[0]['owner'],
        mint: MINT as Parameters<typeof getCreateAssociatedTokenIdempotentInstruction>[0]['mint'],
        tokenProgram: TOKEN_PROGRAM_ID as Parameters<
          typeof getCreateAssociatedTokenIdempotentInstruction
        >[0]['tokenProgram'],
      }),
    ),
    {
      programId: TOKEN_PROGRAM_ID,
      accounts: [
        { address: keyOf(5), isSigner: false, isWritable: true },
        { address: MINT, isSigner: false, isWritable: false },
        { address: ATA, isSigner: false, isWritable: true },
        { address: PAYER, isSigner: true, isWritable: true },
        { address: keyOf(6), isSigner: false, isWritable: false },
      ],
      data: Uint8Array.of(12, 64, 120, 125, 1, 0, 0, 0, 0, 6),
    },
  ],
};

const HEALTHY_NODE = chainAt(200, CONFIRMED);

function firstSent({ callsTo }: SolanaTestNode): SignedTransaction {
  const [bytes] = callsTo('sendTransaction')[0]?.params ?? [];
  return decodeSolanaTransaction(Buffer.from(bytes as string, 'base64'));
}

describe('sending from a Solana wallet', () => {
  let node: SolanaTestNode;

  beforeEach(() => {
    node = solanaTestNodes(() => HEALTHY_NODE);
  });

  function send(wallet: SolanaWalletAdapter): Promise<string> {
    return sendSolanaOperatorInstructions({ ...TRANSFER, wallet, fetchFn: node.fetchFn });
  }

  it('sends what the wallet has signed', async () => {
    const signTransaction = vi.fn<NonNullable<SolanaWalletAdapter['signTransaction']>>(({ transaction }) =>
      Promise.resolve({ signedTransaction: withSignature(transaction) }),
    );

    expect(await send(solanaTestWallet({ signTransaction }))).toBe(encodeBase58(SIGNATURE));

    const [request] = signTransaction.mock.calls[0] ?? [];
    expect(request).toMatchObject({ chain: 'solana:mainnet', address: PAYER });
    const [bytes] = node.callsTo('sendTransaction')[0]?.params ?? [];
    expect(bytes).toBe(encodeBase64(withSignature(request?.transaction ?? new Uint8Array())));
    expect(firstSent(node).instructions).toEqual(TRANSFER.instructions);
  });

  it.each([
    [['legacy', 0], 0],
    [['legacy'], 'legacy'],
    [[], 'legacy'],
  ] as const)(
    'writes a transaction that a wallet for %j can read',
    async (supportedTransactionVersions, version) => {
      await send({ ...signingWallet(), supportedTransactionVersions });

      expect(firstSent(node)).toMatchObject({ version, recentBlockhash: BLOCKHASH });
    },
  );

  it('asks nothing of a wallet that can not sign the version that is needed', async () => {
    const wallet = { ...signingWallet(), supportedTransactionVersions: ['legacy'] as const };
    const request = { ...TRANSFER, wallet, requireV0: true, fetchFn: node.fetchFn };

    await expect(sendSolanaOperatorInstructions(request)).rejects.toMatchObject({
      name: 'NotSentError',
      reason: 'unsupported',
      message: expect.stringContaining('does not advertise v0 transaction support') as string,
    });
    expect(node.calls).toEqual([]);
  });

  it('sends by itself also when the wallet offers to do it', async () => {
    const signAndSendTransaction = vi.fn<NonNullable<SolanaWalletAdapter['signAndSendTransaction']>>();

    await send({ ...signingWallet(), signAndSendTransaction });

    expect(signAndSendTransaction).not.toHaveBeenCalled();
    expect(node.callsTo('sendTransaction')).toHaveLength(1);
  });

  it('leaves the sending to a wallet that can not only sign', async () => {
    const signAndSendTransaction = vi.fn(() => Promise.resolve({ signature: 'SentByTheWallet' }));

    expect(await send(solanaTestWallet({ signAndSendTransaction }))).toBe('SentByTheWallet');
    expect(signAndSendTransaction).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ chain: 'solana:mainnet', address: PAYER }),
    );
    expect(node.callsTo('sendTransaction')).toEqual([]);
  });

  it('names the test network as Wallet Standard does', async () => {
    const signTransaction = vi.fn<NonNullable<SolanaWalletAdapter['signTransaction']>>(({ transaction }) =>
      Promise.resolve({ signedTransaction: withSignature(transaction) }),
    );
    const wallet = solanaTestWallet({ signTransaction });

    await sendSolanaOperatorInstructions({ ...TRANSFER, testnet: true, wallet, fetchFn: node.fetchFn });

    expect(signTransaction).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ chain: 'solana:devnet' }));
  });

  it('asks no node for a wallet that can do neither', async () => {
    await expect(send(solanaTestWallet())).rejects.toMatchObject({
      name: 'NotSentError',
      reason: 'unsupported',
    });
    expect(node.calls).toEqual([]);
  });

  it('knows that nothing was sent when the wallet fails to sign', async () => {
    const signTransaction = () => Promise.reject(new Error('Ledger is locked'));

    await expect(send(solanaTestWallet({ signTransaction }))).rejects.toMatchObject({
      name: 'NotSentError',
      reason: 'other',
    });
    expect(node.callsTo('sendTransaction')).toEqual([]);
  });

  it('knows nothing when a wallet fails after it was asked to send', async () => {
    const trouble = new Error('Internal error');
    const wallet = solanaTestWallet({ signAndSendTransaction: () => Promise.reject(trouble) });

    await expect(send(wallet)).rejects.toBe(trouble);
  });
});

describe('a page that notes what the wallet has signed', () => {
  type OnSigned = (signed: SignedSolanaTransaction) => void | Promise<void>;

  function send(onSigned: OnSigned, wallet = signingWallet()) {
    const node = solanaTestNodes(() => HEALTHY_NODE);
    const sent = sendSolanaOperatorInstructions({ ...TRANSFER, wallet, onSigned, fetchFn: node.fetchFn });
    return { ...node, sent };
  }

  it('gets the transaction with its name before anybody else', async () => {
    const onSigned = vi.fn<OnSigned>(() => {
      expect(callsTo('sendTransaction')).toEqual([]);
    });
    const { callsTo, sent } = send(onSigned);

    await sent;

    const [transaction] = callsTo('sendTransaction')[0]?.params ?? [];
    expect(onSigned).toHaveBeenCalledExactlyOnceWith({
      signature: encodeBase58(SIGNATURE),
      transaction,
      lastValidBlockHeight: LAST_VALID_BLOCK_HEIGHT,
    });
  });

  it('can take its time', async () => {
    const noted = Promise.withResolvers<undefined>();
    const onSigned = vi.fn<OnSigned>(() => noted.promise);
    const { callsTo, sent } = send(onSigned);

    await vi.waitFor(() => {
      expect(onSigned).toHaveBeenCalled();
    });
    expect(callsTo('sendTransaction')).toEqual([]);
    noted.resolve(undefined);

    expect(await sent).toBe(encodeBase58(SIGNATURE));
  });

  it('keeps the transaction back when it can not note it', async () => {
    const { callsTo, sent } = send(() => Promise.reject(new Error('The storage is full')));

    await expect(sent).rejects.toMatchObject({ name: 'NotSentError', message: 'The storage is full' });
    expect(callsTo('sendTransaction')).toEqual([]);
  });

  it('gets nothing when the wallet has changed the transaction', async () => {
    const onSigned = vi.fn<OnSigned>();
    const { sent } = send(onSigned, signingWallet(rewritten(() => ({ instructions: [] }))));

    await expect(sent).rejects.toMatchObject({ reason: 'changed' });
    expect(onSigned).not.toHaveBeenCalled();
  });

  it('gets nothing from a wallet that sends by itself', async () => {
    const onSigned = vi.fn<OnSigned>();
    const signAndSendTransaction = () => Promise.resolve({ signature: 'SentByTheWallet' });

    await send(onSigned, solanaTestWallet({ signAndSendTransaction })).sent;

    expect(onSigned).not.toHaveBeenCalled();
  });
});

describe('sending with several nodes', () => {
  const nodes = { rpcUrl: 'https://first.example.test', fallbackRpcUrls: ['https://second.example.test'] };
  const closed = () => new NodeProblem({}, 403);

  function sendWith(answersOf: (url: string) => NodeAnswers, wallet = signingWallet()) {
    const node = solanaTestNodes(answersOf);
    return {
      ...node,
      sent: sendSolanaOperatorInstructions({ ...TRANSFER, ...nodes, wallet, fetchFn: node.fetchFn }),
    };
  }

  it('sends to the node first that has given the blockhash', async () => {
    const { callsTo, sent } = sendWith((url) =>
      url === nodes.rpcUrl ? { ...HEALTHY_NODE, getLatestBlockhash: closed } : HEALTHY_NODE,
    );

    await sent;

    expect(callsTo('sendTransaction').map(({ url }) => url)).toEqual(nodes.fallbackRpcUrls);
  });

  it('asks the other nodes when that one does not take the transaction', async () => {
    const { callsTo, sent } = sendWith((url) =>
      url === nodes.rpcUrl
        ? { ...HEALTHY_NODE, getLatestBlockhash: closed }
        : { ...HEALTHY_NODE, sendTransaction: closed },
    );

    await sent;

    expect(callsTo('sendTransaction').map(({ url }) => url)).toEqual([
      ...nodes.fallbackRpcUrls,
      nodes.rpcUrl,
    ]);
  });

  it('does not bother the wallet when no node can be reached', async () => {
    const signTransaction = vi.fn<NonNullable<SolanaWalletAdapter['signTransaction']>>();
    const { sent } = sendWith(
      () => ({ getLatestBlockhash: closed }),
      solanaTestWallet({ signTransaction }),
    );

    await expect(sent).rejects.toMatchObject({
      name: 'NotSentError',
      reason: 'no-node',
      message: 'Solana RPC HTTP 403',
    });
    expect(signTransaction).not.toHaveBeenCalled();
  });
});

describe('a transaction that the wallet has changed', () => {
  type Instructions = readonly SolanaWireInstruction[];

  const GUARD: SolanaWireInstruction = {
    programId: 'L2TExMFKdjpN9kozasaurPirfHy9P8sbXoAN1qA3S95',
    accounts: [{ address: PAYER, isSigner: true, isWritable: true }],
    data: someBytes(20),
  };
  const APPROVE: SolanaWireInstruction = {
    programId: TOKEN_PROGRAM_ID,
    accounts: [
      { address: keyOf(5), isSigner: false, isWritable: true },
      { address: keyOf(66), isSigner: false, isWritable: false },
      { address: PAYER, isSigner: true, isWritable: false },
    ],
    data: Uint8Array.of(4, ...new Uint8Array(8).fill(255)),
  };
  const MORE_SOL: SolanaWireInstruction = {
    programId: SYSTEM_PROGRAM_ID,
    accounts: [
      { address: PAYER, isSigner: true, isWritable: true },
      { address: keyOf(66), isSigner: false, isWritable: true },
    ],
    data: Uint8Array.of(2, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0),
  };
  const SIGNED_BY_ANOTHER: SolanaWireInstruction = {
    programId: 'L2TExMFKdjpN9kozasaurPirfHy9P8sbXoAN1qA3S95',
    accounts: [{ address: keyOf(66), isSigner: true, isWritable: true }],
    data: someBytes(20),
  };

  const changed = (change: (instructions: Instructions) => Instructions): Rewrite =>
    rewritten(({ instructions }) => ({ instructions: change(instructions) }));

  const withTransfer = (
    change: (transfer: SolanaWireInstruction) => Partial<SolanaWireInstruction>,
  ): Rewrite =>
    changed((instructions) =>
      instructions.map((instruction, index) =>
        index === instructions.length - 1 ? { ...instruction, ...change(instruction) } : instruction,
      ),
    );

  const withAccount = (index: number, account: SolanaAccountMeta): Rewrite =>
    withTransfer(({ accounts }) => ({ accounts: accounts.with(index, account) }));

  const stranger = (isWritable: boolean): SolanaAccountMeta => ({
    address: keyOf(66),
    isSigner: false,
    isWritable,
  });

  let node: SolanaTestNode;

  beforeEach(() => {
    node = solanaTestNodes(() => HEALTHY_NODE);
  });

  it.each<[string, Rewrite]>([
    [
      'only sets its own compute budget',
      changed((all) => [setComputeBudget(2, 144, 208, 3, 0), ...all.slice(1)]),
    ],
    ['only drops the compute budget', changed((all) => all.slice(2))],
    ['only adds its guard in front', changed((all) => [GUARD, ...all])],
    ['only adds its guard in between', changed((all) => all.toSpliced(3, 0, GUARD))],
    ['only adds its guard behind', changed((all) => [...all, GUARD])],
  ])('goes out when the wallet %s', async (_change, rewrite) => {
    const sent = sendSolanaOperatorInstructions({
      ...TRANSFER,
      wallet: signingWallet(rewrite),
      fetchFn: node.fetchFn,
    });

    expect(await sent).toBe(encodeBase58(SIGNATURE));
    expect(node.callsTo('sendTransaction')).toHaveLength(1);
  });

  it.each<[string, Rewrite]>([
    ['moves another amount', withTransfer(({ data }) => ({ data: data.with(1, 7) }))],
    ['takes the token from another account', withAccount(0, stranger(true))],
    ['moves another token', withAccount(1, stranger(false))],
    ['pays someone else', withAccount(2, stranger(true))],
    ['names another payment', withAccount(4, stranger(false))],
    ['names no payment', withTransfer(({ accounts }) => ({ accounts: accounts.slice(0, 4) }))],
    ['has another program move the token', withTransfer(() => ({ programId: keyOf(77) }))],
    ['opens no token account', changed((all) => all.toSpliced(2, 1))],
    ['pays twice', changed((all) => [...all, ...all.slice(-1)])],
    [
      'pays before it opens the token account',
      changed((all) => [...all.slice(0, 2), ...all.slice(2).toReversed()]),
    ],
    ['lets someone else spend the token', changed((all) => [...all, APPROVE])],
    ['adds a transfer of SOL', changed((all) => [...all, MORE_SOL])],
    ['calls a program that nobody knows', changed((all) => [...all, { ...GUARD, programId: keyOf(77) }])],
    ['needs another signature', changed((all) => [...all, SIGNED_BY_ANOTHER])],
    ['has someone else pay the fee', rewritten(() => ({ feePayer: keyOf(66) }))],
    ['is valid for another time', rewritten(() => ({ recentBlockhash: keyOf(99) }))],
    ['has another version', rewritten(() => ({ version: 'legacy' }))],
    [
      'reads its accounts from a table',
      (bytes) => Uint8Array.of(...bytes.slice(0, -1), 1, ...new Uint8Array(32), 1, 0, 0),
    ],
    ['has more bytes', (bytes) => Uint8Array.of(...bytes, 0)],
    ['has fewer bytes', (bytes) => bytes.slice(0, -10)],
    ['is empty', () => new Uint8Array()],
  ])('stays here when it %s', async (_change, rewrite) => {
    const sent = sendSolanaOperatorInstructions({
      ...TRANSFER,
      wallet: signingWallet(rewrite),
      fetchFn: node.fetchFn,
    });

    await expect(sent).rejects.toMatchObject({
      name: 'NotSentError',
      reason: 'changed',
      message: "Your wallet changed this transaction, so this page didn't send it.",
    });
    expect(node.callsTo('sendTransaction')).toEqual([]);
  });

  it('stays here when someone else pays the fee and no instruction names the payer', async () => {
    const instructions = TRANSFER.instructions.map((instruction) => ({ ...instruction, accounts: [] }));
    const wallet = signingWallet(rewritten(() => ({ feePayer: keyOf(66) })));

    await expect(
      sendSolanaOperatorInstructions({ ...TRANSFER, instructions, wallet, fetchFn: node.fetchFn }),
    ).rejects.toMatchObject({ reason: 'changed' });
    expect(node.callsTo('sendTransaction')).toEqual([]);
  });
});

describe('a payment that is tried on a node before the wallet opens', () => {
  const NODES = { rpcUrl: 'https://first.example.test', fallbackRpcUrls: ['https://second.example.test'] };
  const AMOUNT = 25_000_000n;
  const DEVNET = 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1';
  /** An error of the zkpay program. */
  const DESTINATION_FROZEN = 0x7a6b_0010;
  const signTransaction = vi.fn<NonNullable<SolanaWalletAdapter['signTransaction']>>();
  const onExecutionMode = vi.fn();

  const simulated = (err: unknown) => () => ({ value: { err, logs: [], unitsConsumed: 450 } });
  const closed = () => new NodeProblem({}, 403);
  const willing = () => ({ ...HEALTHY_NODE, simulateTransaction: simulated(null) });

  beforeEach(() => {
    onExecutionMode.mockReset();
    signTransaction
      .mockReset()
      .mockImplementation(({ transaction }) =>
        Promise.resolve({ signedTransaction: withSignature(transaction) }),
      );
  });

  async function pay(answersOf: (url: string) => NodeAnswers, wallet = solanaTestWallet({ signTransaction })) {
    const { id: text, deposit } = await mintId(
      { network: 'solana-devnet', asset: 'SOL', amount: AMOUNT },
      { destination: keyOf(5) },
    );
    const node = solanaTestNodes(answersOf);
    const payment = sendSolanaAtomicOrPlainPayment({
      ...NODES,
      wallet,
      testnet: true,
      id: decodeId(text),
      anchor: anchorFromRegistry(getSnapshot(), 'solana', 1, DEVNET),
      amountAtomic: AMOUNT,
      onExecutionMode,
      fetchFn: node.fetchFn,
    });
    return { node, deposit: deposit.address, payment };
  }

  it('goes out as it was planned, and the page hears how before the wallet is asked', async () => {
    onExecutionMode.mockImplementation(() => {
      expect(signTransaction).not.toHaveBeenCalled();
    });

    const { node, deposit, payment } = await pay(willing);

    expect(await payment).toBe(encodeBase58(SIGNATURE));
    expect(onExecutionMode).toHaveBeenCalledExactlyOnceWith('plain-transfer');
    expect(firstSent(node).instructions.at(-1)).toMatchObject({
      programId: SYSTEM_PROGRAM_ID,
      accounts: [{ address: PAYER }, { address: deposit }],
    });
  });

  it('stays here when the wallet has changed it', async () => {
    const { node, payment } = await pay(willing, signingWallet(rewritten(() => ({ instructions: [] }))));

    await expect(payment).rejects.toMatchObject({
      name: 'NotSentError',
      reason: 'changed',
      message: "Your wallet changed this payment, so this page didn't send it. Copy the address instead.",
    });
    expect(node.callsTo('sendTransaction')).toEqual([]);
  });

  it('is known to be unsent when the wallet fails to open', async () => {
    const connect = () => Promise.reject(new Error('Locked'));
    const { node, payment } = await pay(willing, { ...signingWallet(), connect });

    await expect(payment).rejects.toMatchObject({ name: 'NotSentError', reason: 'other' });
    expect(node.calls).toEqual([]);
  });

  it.each([
    ['the payer has nothing', 'InvalidAccountForFee', 'not-enough'],
    ['the payer has less than the amount', { InstructionError: [1, { Custom: 1 }] }, 'not-enough'],
    [
      'the amount can not open the account it goes to',
      { InsufficientFundsForRent: { account_index: 1 } },
      'too-small',
    ],
    [
      'the merchant has a frozen token account',
      { InstructionError: [1, { Custom: DESTINATION_FROZEN }] },
      'recipient-frozen',
    ],
    ['a program fails in another way', { InstructionError: [1, 'InvalidAccountData'] }, 'refused'],
  ])('says why and does not open the wallet when %s', async (_case, err, reason) => {
    const { payment } = await pay(() => ({ ...HEALTHY_NODE, simulateTransaction: simulated(err) }));

    await expect(payment).rejects.toMatchObject({ name: 'NotSentError', reason });
    expect(signTransaction).not.toHaveBeenCalled();
  });

  it('is tried on the next node when the first one turns the page away', async () => {
    const { node, payment } = await pay((url) => ({
      ...HEALTHY_NODE,
      simulateTransaction: url === NODES.rpcUrl ? closed : simulated(null),
    }));

    await payment;

    expect(new Set(node.callsTo('simulateTransaction').map(({ url }) => url))).toEqual(
      new Set([NODES.rpcUrl, ...NODES.fallbackRpcUrls]),
    );
  });

  it('asks a node that has answered when another one hangs', async () => {
    const hangs = () => new Promise<never>(() => undefined);
    const { node, payment } = await pay((url) =>
      url === NODES.rpcUrl
        ? { getLatestBlockhash: hangs, simulateTransaction: hangs, getEpochInfo: hangs }
        : { ...HEALTHY_NODE, simulateTransaction: simulated(null) },
    );

    await payment;

    expect(new Set(node.callsTo('simulateTransaction').map(({ url }) => url))).toEqual(
      new Set(NODES.fallbackRpcUrls),
    );
  });

  it('does not open the wallet when no node can try it', async () => {
    const { payment } = await pay(() => ({ ...HEALTHY_NODE, simulateTransaction: closed }));

    await expect(payment).rejects.toMatchObject({ name: 'NotSentError', reason: 'no-node' });
    expect(signTransaction).not.toHaveBeenCalled();
  });
});
