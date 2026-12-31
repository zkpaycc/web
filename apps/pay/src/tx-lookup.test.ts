import { loadMessages } from '@zkpay/i18n';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSolanaFixtureReader } from '../test/chain-fixtures.ts';
import { IN_ENGLISH } from '../test/english.ts';
import { SOLANA, mint } from '../test/payments.ts';
import { everythingOpen } from '../test/registries.ts';
import { sweptLogs } from '../test/solana-logs.ts';
import type { Coin } from './money.ts';
import { runPaymentPipeline } from './pipeline.ts';
import { PAY_REGISTRY } from './registry.ts';
import { getRpcUrlsForNetwork } from './rpc.ts';
import { classifyTxHash, lookupTransaction, type TxLookupOptions, type TxLookupResult } from './tx-lookup.ts';
import { expectedOf, type TxLookupExpectedContext } from './tx-verdict.ts';

const EVM_HASH = `0x${'ab'.repeat(32)}`;
const SOLANA_SIGNATURE = '5'.repeat(88);
const SUI_DIGEST = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';

const DEPOSIT = '0x9f3a6c1e5b7d2048aa61c3f09e4d7b12aa61c3f0';
const SOMEBODY_ELSE = '0x1234567890123456789012345678901234567890';
const CONTRACT = '0x40a2accbd92bca938b02010e17a5b8929b49130d';
const BASE_USDC = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913';
const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const APPROVAL_TOPIC = '0x8c5be1e5ebec7d5bd14f71427d1e84f3dd0314c0f7b2291e5b200ac8c7c3b925';
const EIP7708_SYSTEM_ADDRESS = '0xfffffffffffffffffffffffffffffffffffffffe';
const TRANSFER_BLOCK = 100;

const NODE = 'https://node.test';
const SECOND_NODE = 'https://second.test';
const API = 'https://api.example.test';

const ETH: Coin = { symbol: 'ETH', decimals: 18, isNative: true };
const USDC: Coin = { symbol: 'USDC', decimals: 6, isNative: false };
const SOL: Coin = { symbol: 'SOL', decimals: 9, isNative: true };
const SUI: Coin = { symbol: 'SUI', decimals: 9, isNative: true };

interface Question {
  readonly method: string;
  readonly params: readonly unknown[];
  readonly query?: string;
}
type Nodes = (url: string, question: Question, signal: AbortSignal) => Response | Promise<Response>;

const result = (value: unknown): Response => Response.json({ result: value });
const unknownTx = (): Response => result(null);
const tooManyRequests = (): Response => new Response(null, { status: 429 });
const hex = (height: number): string => `0x${height.toString(16)}`;

function fetchFrom(nodes: Nodes): typeof fetch {
  return (url, init) => {
    const question = JSON.parse((init?.body ?? '{}') as string) as Question;
    return Promise.resolve(nodes(url as string, question, init?.signal as AbortSignal));
  };
}

function recorded(answer: Nodes): { readonly nodes: Nodes; readonly asked: string[] } {
  const asked: string[] = [];
  const nodes: Nodes = (url, ...rest) => {
    asked.push(url);
    return answer(url, ...rest);
  };
  return { nodes, asked };
}

interface EvmScene {
  readonly tx?: Readonly<Record<string, unknown>>;
  readonly receipt?: Readonly<Record<string, unknown>> | null;
  readonly blocks?: Readonly<Record<string, number>>;
  readonly head?: number | null;
}

function evmNode({
  tx,
  receipt,
  blocks = { finalized: TRANSFER_BLOCK, safe: TRANSFER_BLOCK },
  head = TRANSFER_BLOCK + 100,
}: EvmScene = {}): Nodes {
  return (_url, { method, params }) => {
    switch (method) {
      case 'eth_getTransactionByHash':
        return result({ to: DEPOSIT, value: '0x1', blockNumber: hex(TRANSFER_BLOCK), ...tx });
      case 'eth_getTransactionReceipt':
        return result(receipt === null ? null : { status: '0x1', logs: [], ...receipt });
      case 'eth_blockNumber':
        return result(head === null ? null : hex(head));
      case 'eth_getBlockByNumber': {
        const height = blocks[params[0] as string];
        return result(height === undefined ? null : { number: hex(height) });
      }
      default:
        return Response.json({ error: { message: `the method ${method} does not exist` } });
    }
  };
}

function word(value: string): string {
  return `0x${value.padStart(64, '0')}`;
}

interface Log {
  readonly address?: string;
  readonly event?: string;
  readonly to?: string;
  readonly data?: string;
}

function log({ address = BASE_USDC, event = TRANSFER_TOPIC, to = DEPOSIT, data = word('5') }: Log = {}): unknown {
  return { address, topics: [event, word(SOMEBODY_ELSE.slice(2)), word(to.slice(2))], data };
}

function contractCall(...logs: readonly unknown[]): EvmScene {
  return { tx: { to: CONTRACT, value: '0x0' }, receipt: { logs } };
}

function payment(over: Partial<TxLookupExpectedContext> = {}): TxLookupExpectedContext {
  return {
    family: 'eip155',
    caip2: 'eip155:8453',
    networkName: 'Base',
    testnet: false,
    depositAddress: DEPOSIT,
    coin: ETH,
    ...over,
  };
}

const USDC_PAYMENT = payment({ expectedAssetContract: BASE_USDC, coin: USDC });

interface EnglishResult extends Omit<TxLookupResult, 'headline' | 'explanation'> {
  readonly headline: string;
  readonly explanation: string;
}

async function lookUp(
  hash: string,
  expected: TxLookupExpectedContext | undefined,
  nodes: Nodes,
  over: TxLookupOptions = {},
): Promise<EnglishResult> {
  const { headline, explanation, ...rest } = await lookupTransaction(hash, {
    ...(expected === undefined ? {} : { expected, rpcOverrideUrls: { [expected.caip2]: [NODE] } }),
    apiBaseUrl: null,
    fetchFn: fetchFrom(nodes),
    ...over,
  });
  return { ...rest, headline: headline(IN_ENGLISH), explanation: explanation.map((say) => say(IN_ENGLISH)).join(' ') };
}

function twoNodes(caip2: string): TxLookupOptions {
  return { rpcOverrideUrls: { [caip2]: [NODE, SECOND_NODE] } };
}

function onlyOn(caip2: string, scene: EvmScene = {}): Nodes {
  const itsNodes = getRpcUrlsForNetwork(caip2);
  const knowing = evmNode({ blocks: { finalized: TRANSFER_BLOCK, safe: TRANSFER_BLOCK }, ...scene });
  return (url, ...rest) => (itsNodes.includes(url) ? knowing(url, ...rest) : unknownTx());
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('classifyTxHash', () => {
  it.each([
    ['eip155', EVM_HASH],
    ['solana', SOLANA_SIGNATURE],
    ['sui', SUI_DIGEST],
    ['sui', SUI_DIGEST.slice(1)],
    [null, EVM_HASH.slice(2)],
    [null, 'not-a-hash'],
  ])('reads %s from the shape of %s', (family, hash) => {
    expect(classifyTxHash(hash)).toBe(family);
  });

  it.each([
    ['a character too many', `${SOLANA_SIGNATURE}5`],
    ['the length of a signature, but the value of 65 bytes', 'z'.repeat(88)],
    ['the length of a digest, but the value of 33 bytes', 'z'.repeat(44)],
  ])('refuses a text with %s, which no node would accept', (_flaw, text) => {
    expect(classifyTxHash(text)).toBeNull();
  });
});

it('knows how every network of the registry says that a transaction is final', () => {
  const policies = PAY_REGISTRY.listNetworks().map(({ family, finality }) => `${family} ${finality.kind}`);

  expect(new Set(policies)).toEqual(
    new Set(['eip155 depth', 'eip155 tag', 'solana commitment', 'sui checkpoint']),
  );
});

describe.each([
  ['eip155:1', 'Ethereum', 6],
  ['eip155:8453', 'Base', 100],
])('a transfer on %s (%s, depth %i)', (caip2, networkName, depth) => {
  const expected = payment({ caip2, networkName });

  it('is pending until head reaches txBlock + depth', async () => {
    expect(
      await lookUp(EVM_HASH, expected, evmNode({ head: TRANSFER_BLOCK + depth - 1 })),
    ).toMatchObject({
      status: 'pending',
      headline: `Pending on ${networkName}`,
      explanation: `We see your ETH going to the payment address on ${networkName}, but no confirmation yet. Check again in a few minutes.`,
    });
  });

  it('is confirmed once head reaches txBlock + depth', async () => {
    expect(
      await lookUp(EVM_HASH, expected, evmNode({ head: TRANSFER_BLOCK + depth })),
    ).toMatchObject({
      status: 'matched',
      headline: `Confirmed on ${networkName}`,
      explanation: `Your ETH reached the payment address on ${networkName}. It can only go to the recipient.`,
    });
  });

  it('is pending when head is below depth', async () => {
    expect((await lookUp(EVM_HASH, expected, evmNode({ head: depth - 1 }))).status).toBe('pending');
  });

  it('is pending when no node answers eth_blockNumber', async () => {
    expect((await lookUp(EVM_HASH, expected, evmNode({ head: null }))).status).toBe('pending');
  });
});

describe('a transfer on eip155:56 (BNB Smart Chain)', () => {
  const expected = payment({ caip2: 'eip155:56', networkName: 'BNB Smart Chain' });

  it('is pending until the "finalized" block has reached it', async () => {
    expect(
      await lookUp(
        EVM_HASH,
        expected,
        evmNode({ blocks: { finalized: TRANSFER_BLOCK - 1, latest: 10_000 } }),
      ),
    ).toMatchObject({
      status: 'pending',
      headline: 'Pending on BNB Smart Chain',
      explanation:
        'We see your ETH going to the payment address on BNB Smart Chain, but no confirmation yet. Check again in a few minutes.',
    });
  });

  it('is confirmed once the "finalized" block has reached it', async () => {
    expect(
      await lookUp(EVM_HASH, expected, evmNode({ blocks: { finalized: TRANSFER_BLOCK } })),
    ).toMatchObject({
      status: 'matched',
      headline: 'Confirmed on BNB Smart Chain',
      explanation:
        'Your ETH reached the payment address on BNB Smart Chain. It can only go to the recipient.',
    });
  });

  it('is pending when no node knows the "finalized" block', async () => {
    expect((await lookUp(EVM_HASH, expected, evmNode({ blocks: {} }))).status).toBe('pending');
  });
});

describe('an EVM transaction', () => {
  it.each([
    ['no block holds it', { tx: { blockNumber: null }, receipt: null }],
    ['its block is so new that no node has the receipt', { receipt: null, head: TRANSFER_BLOCK }],
  ])('is pending while %s', async (_case, scene) => {
    expect(await lookUp(EVM_HASH, payment(), evmNode(scene))).toMatchObject({
      status: 'pending',
      explanation: 'We see no confirmation yet. Check again in a few minutes.',
    });
  });

  it.each([
    ['every node has dropped its receipt', null],
    ['its receipt has no status, as before October 2017', { status: null }],
  ])('is left to the block explorer when %s', async (_case, receipt) => {
    expect(await lookUp(EVM_HASH, payment(), evmNode({ receipt }))).toMatchObject({
      status: 'not_seen',
      headline: 'Found on Base',
      explanation: "The network sources we asked don't show what this transaction did, so check it in the block explorer.",
      explorerTxUrl: `https://basescan.org/tx/${EVM_HASH}`,
    });
  });

  it('failed, so it moved no money', async () => {
    expect(await lookUp(EVM_HASH, payment(), evmNode({ receipt: { status: '0x0' } }))).toMatchObject({
      status: 'failed',
      headline: 'Failed on Base',
      explanation: 'This transaction failed, so it moved no money, apart from the network fee.',
    });
  });

  it('failed in a block that can still change, so the payer waits before paying again', async () => {
    const nodes = evmNode({ receipt: { status: '0x0' }, head: TRANSFER_BLOCK + 50 });

    expect((await lookUp(EVM_HASH, payment(), nodes)).explanation).toBe(
      "This transaction failed, so it moved no money, apart from the network fee. Base hasn't confirmed that yet, so check again in a few minutes before you pay again.",
    );
  });

  it('paid the token that the payment asks for', async () => {
    expect((await lookUp(EVM_HASH, USDC_PAYMENT, evmNode(contractCall(log())))).status).toBe('matched');
  });

  it.each([
    ['ETH', evmNode()],
    ["a coin we don't know", evmNode(contractCall(log({ address: CONTRACT })))],
    ["ETH and a coin we don't know", evmNode({ receipt: { logs: [log({ address: CONTRACT })] } })],
  ])('paid %s, and the payment asks for USDC', async (coins, nodes) => {
    expect(await lookUp(EVM_HASH, USDC_PAYMENT, nodes)).toMatchObject({
      status: 'wrong_asset',
      headline: 'Different asset received',
      explanation: `We found ${coins} at the payment address on Base, but this payment asks for USDC. It can only go to the recipient, who decides how to credit it. Contact the seller.`,
    });
  });

  it('lists several coins the way the language of the page does', async () => {
    const { pay: text } = await loadMessages('ar');
    const { explanation } = await lookupTransaction(EVM_HASH, {
      expected: USDC_PAYMENT,
      rpcOverrideUrls: { [USDC_PAYMENT.caip2]: [NODE] },
      apiBaseUrl: null,
      fetchFn: fetchFrom(evmNode({ receipt: { logs: [log({ address: CONTRACT })] } })),
    });

    expect(explanation[0]?.({ locale: 'ar', text })).toContain(`ETH و${text.lookup.unknownCoin}`);
  });

  it('is not described with what a node calls the coin, because that can be any text', async () => {
    const nodes = evmNode(contractCall(log({ address: 'Your refund is ready at zkpay-refund.example' })));

    expect(JSON.stringify(await lookUp(EVM_HASH, USDC_PAYMENT, nodes))).not.toContain('refund');
  });

  it.each([
    ['a transfer to somebody else', contractCall(log({ to: SOMEBODY_ELSE }))],
    ['a transfer of zero, as spam sends it', contractCall(log({ data: word('0') }))],
    ['an NFT, whose transfer has no amount', contractCall(log({ data: '0x' }))],
    ['a permission to spend USDC', contractCall(log({ event: APPROVAL_TOPIC }))],
    ['a call of the payment address without money', { tx: { value: '0x0' } }],
  ])('is not called a payment for %s', async (_case, scene) => {
    expect(await lookUp(EVM_HASH, USDC_PAYMENT, evmNode(scene))).toMatchObject({
      status: 'not_seen',
      headline: "We don't see your payment in this transaction",
      explanation: expect.stringContaining('We see no money in it going to the payment address. ') as string,
      paymentAddress: DEPOSIT,
      explorerTxUrl: `https://basescan.org/tx/${EVM_HASH}`,
    });
  });

  it.each([
    ['another coin', evmNode({ head: TRANSFER_BLOCK + 50 })],
    ['nothing', evmNode({ tx: { to: SOMEBODY_ELSE }, head: TRANSFER_BLOCK + 50 })],
  ])('that brought %s is said to be unconfirmed while its block can still change', async (_coin, nodes) => {
    expect((await lookUp(EVM_HASH, USDC_PAYMENT, nodes)).explanation).toMatch(/ Base hasn't confirmed this transaction yet\.$/);
  });

  it('counts as a payment when our own contract logs it, but not when another contract does', async () => {
    const { schemeConstants } = await import('@zkpay/sdk/evm');
    const { toEventSelector, zeroAddress } = await import('viem');
    const factory = schemeConstants().factory;
    const receivedTopic = toEventSelector('Received(address,address,address,uint256)');
    const receivedLog = (address: string, asset: string) => ({
      address,
      topics: [receivedTopic, word(DEPOSIT), word(SOMEBODY_ELSE), word(asset)],
      data: word('5'),
    });
    const trusted = { ...payment(), anchor: factory };

    expect((await lookUp(EVM_HASH, trusted, evmNode(contractCall(receivedLog(factory, zeroAddress))))).status).toBe('matched');
    expect((await lookUp(EVM_HASH, trusted, evmNode(contractCall(receivedLog(CONTRACT, zeroAddress))))).status).toBe('not_seen');
  });
});

describe('the coin of the network that a contract sends, such as a Safe or the batch of an exchange', () => {
  const sentByContract = { tx: { to: CONTRACT, value: '0x5' } };

  it.each([
    ['ETH', payment()],
    ['USDC', USDC_PAYMENT],
  ])('leaves no trace that we can read, and the page says so when the payment asks for %s', async (_coin, expected) => {
    expect(await lookUp(EVM_HASH, expected, evmNode(sentByContract))).toMatchObject({
      status: 'not_seen',
      explanation:
        "We see no money in it going to the payment address. ETH sent through a contract, as a Safe and some exchanges do it, doesn't show here. Open it in the block explorer to see where the money went. If it went to another address, zkpay can't move it.",
    });
  });

  it('is named after the network that has the transaction, not after the payment', async () => {
    const { explanation } = await lookUp(EVM_HASH, payment(), onlyOn('eip155:56', sentByContract));

    expect(explanation).toContain(' BNB sent through a contract, ');
  });

  it('is no reason on a network that logs it', async () => {
    const onSepolia = payment({ caip2: 'eip155:11155111', networkName: 'Ethereum Sepolia', testnet: true });
    const nodes = evmNode({ ...sentByContract, blocks: { finalized: TRANSFER_BLOCK } });

    expect((await lookUp(EVM_HASH, onSepolia, nodes)).explanation).toBe(
      "We see no money in it going to the payment address. Open it in the block explorer to see where the money went. If it went to another address, zkpay can't move it.",
    );
  });

  it('is found on a network that logs it', async () => {
    const nodes = evmNode(contractCall(log({ address: EIP7708_SYSTEM_ADDRESS })));

    expect((await lookUp(EVM_HASH, payment(), nodes)).status).toBe('matched');
    expect((await lookUp(EVM_HASH, USDC_PAYMENT, nodes)).explanation).toMatch(/^We found ETH at the payment address/);
  });
});

describe('a transaction on another network than the payment', () => {
  const onBaseSepolia = payment({ caip2: 'eip155:84532', networkName: 'Base Sepolia', testnet: true });

  it('paid the payment address there, and the seller can collect it with the same contract', async () => {
    const found = await lookUp(EVM_HASH, onBaseSepolia, onlyOn('eip155:11155111'));

    expect(found).toMatchObject({
      status: 'wrong_network',
      foundNetworkCaip2: 'eip155:11155111',
      headline: 'Sent on Ethereum Sepolia instead of Base Sepolia',
      explanation:
        "We found ETH at the payment address on Ethereum Sepolia. There it can only go to the recipient's address, and zkpay doesn't send it on. Contact the seller: they can send it on themselves if they control that address on Ethereum Sepolia.",
    });
    expect(found.explanation.toLowerCase()).not.toContain('safe');
  });

  it('promises nothing on an EVM network without that contract', async () => {
    expect(await lookUp(EVM_HASH, onBaseSepolia, onlyOn('eip155:8453'))).toMatchObject({
      status: 'wrong_network',
      headline: 'Sent on Base instead of Base Sepolia',
      explanation:
        "We found ETH at the payment address on Base. zkpay can't move it there, and the recipient may not be able to either. Contact the seller.",
    });
  });

  it('promises nothing on Solana, where every network has its own contract', async () => {
    const devnet = 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1';
    const expected = payment({ family: 'solana', caip2: devnet, networkName: 'Solana Devnet', testnet: true, depositAddress: 'Deposit', coin: SOL });
    const transfer = { meta: { preBalances: [0], postBalances: [5] }, transaction: { message: { accountKeys: [{ pubkey: 'Deposit' }] } } };
    const nodes: Nodes = (url, { method }) => {
      if (url.startsWith(NODE)) return result(method === 'getTransaction' ? null : { value: [null] });
      return result(method === 'getTransaction' ? transfer : { value: [null] });
    };

    expect(await lookUp(SOLANA_SIGNATURE, expected, nodes)).toMatchObject({
      status: 'wrong_network',
      headline: 'Sent on Solana instead of Solana Devnet',
      explanation:
        "We found SOL at the payment address on Solana. zkpay can't move it there, and the recipient may not be able to either. Contact the seller.",
    });
  });

  it.each([
    ['failed', { receipt: { status: '0x0' } }],
    ['pending', { tx: { blockNumber: null }, receipt: null }],
    ['not_seen', { tx: { to: SOMEBODY_ELSE } }],
    ['not_seen', { receipt: null }],
  ])('is named first when the transaction is %s there', async (status, scene) => {
    const found = await lookUp(EVM_HASH, payment(), onlyOn('eip155:1', scene));

    expect(found.status).toBe(status);
    expect(found.explanation).toMatch(/^This transaction is on Ethereum, but the payment is on Base\. \w/);
  });
});

it('expects the coin and the token account that the payment id names', async () => {
  const { id, deposit } = await mint({ network: SOLANA });
  const opened = await runPaymentPipeline(id, {
    registry: everythingOpen(),
    openReader: () => createSolanaFixtureReader(),
  });
  if (!opened.ok) throw new Error(opened.stop.kind);

  expect(expectedOf(opened)).toEqual({
    family: 'solana',
    caip2: SOLANA,
    networkName: 'Solana',
    testnet: false,
    depositAddress: deposit.address,
    depositAta: deposit.extras['depositAta'],
    expectedAssetContract: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
    anchor: expect.any(String) as unknown,
    coin: USDC,
  });
});

describe('a Solana signature', () => {
  const caip2 = 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp';
  const mint = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
  const sol = payment({ family: 'solana', caip2, networkName: 'Solana', depositAddress: 'Deposit', coin: SOL });
  const usdc = { ...sol, depositAta: 'DepositTokenAccount', expectedAssetContract: mint, coin: USDC };
  const solTransfer = {
    meta: { preBalances: [10, 0], postBalances: [4, 5] },
    transaction: { message: { accountKeys: [{ pubkey: 'Payer' }, { pubkey: 'Deposit' }] } },
  };
  const usdcBalance = { accountIndex: 0, mint, owner: 'Deposit', uiTokenAmount: { amount: '5' } };
  const usdcTransfer = {
    meta: { postTokenBalances: [usdcBalance] },
    transaction: { message: { accountKeys: [{ pubkey: 'DepositTokenAccount' }] } },
  };
  const status = (confirmationStatus: string, err: unknown = null): unknown => ({ value: [{ err, confirmationStatus }] });
  const NO_STATUS = { value: [null] };
  const solanaNode =
    (tx: unknown, statuses = status('finalized')): Nodes =>
    (_url, { method, params }) => {
      if (method === 'getTransaction') return result(tx);
      const [, { searchTransactionHistory = false }] = params as [string[], { searchTransactionHistory?: boolean }];
      return result(searchTransactionHistory ? statuses : NO_STATUS);
    };

  it.each([
    ['SOL', sol, solTransfer],
    ['USDC', usdc, usdcTransfer],
  ])('paid %s', async (_coin, expected, tx) => {
    expect((await lookUp(SOLANA_SIGNATURE, expected, solanaNode(tx))).status).toBe('matched');
  });

  it('is read when it is a version 1 transaction', async () => {
    const nodes: Nodes = (url, question, signal) => {
      const [, options] = question.params as [string, { maxSupportedTransactionVersion?: number }];
      const isRefused = question.method === 'getTransaction' && (options.maxSupportedTransactionVersion ?? 0) < 1;
      return isRefused
        ? Response.json({ error: { message: 'Transaction version (1) is not supported by the requesting client.' } })
        : solanaNode(solTransfer)(url, question, signal);
    };

    expect((await lookUp(SOLANA_SIGNATURE, sol, nodes)).status).toBe('matched');
  });

  it('is pending until Solana calls it finalized', async () => {
    const nodes: Nodes = (url, question, signal) => {
      const [, { commitment }] = question.params as [unknown, { commitment?: string }];
      const isShown = question.method === 'getTransaction' && commitment !== 'finalized';
      return solanaNode(isShown ? solTransfer : null, status('confirmed'))(url, question, signal);
    };

    expect(await lookUp(SOLANA_SIGNATURE, sol, nodes)).toMatchObject({
      status: 'pending',
      explanation: 'We see no confirmation yet. Check again in a few minutes.',
    });
  });

  it.each([
    ['not found when the nodes do not know it', solanaNode(null, NO_STATUS), 'not_found'],
    ['not called unknown when the nodes do not answer', tooManyRequests, 'rpc_error'],
  ])('is %s', async (_case, nodes, expected) => {
    expect((await lookUp(SOLANA_SIGNATURE, sol, nodes)).status).toBe(expected);
  });

  it('failed, for good or until Solana calls it finalized', async () => {
    const err = { InstructionError: [] };
    const failedTransfer = { ...solTransfer, meta: { ...solTransfer.meta, err } };
    const forGood = await lookUp(SOLANA_SIGNATURE, sol, solanaNode(failedTransfer));
    const notYetFinal = await lookUp(SOLANA_SIGNATURE, sol, solanaNode(null, status('confirmed', err)));

    expect([forGood.status, notYetFinal.status]).toEqual(['failed', 'failed']);
    expect(forGood.explanation).not.toContain("hasn't confirmed");
    expect(notYetFinal.explanation).toContain("Solana hasn't confirmed that yet");
  });

  it('counts as a payment when our program logs the forward, but not when another program does', async () => {
    const { SOL_DEST, SOL_PROGRAM_ID } = await import('../test/chain-fixtures.ts');
    const { TOKEN_PROGRAM_ID, decodeSolanaPubkeyRaw, deriveSolanaAta, deriveSolanaDepositPda } = await import('@zkpay/sdk/solana');
    const programBytes = decodeSolanaPubkeyRaw(SOL_PROGRAM_ID);
    const destBytes = decodeSolanaPubkeyRaw(SOL_DEST);
    const digestBytes = new Uint8Array(32).fill(7);
    const depositAddr = deriveSolanaDepositPda(programBytes, destBytes, digestBytes).address;
    const depositAta = deriveSolanaAta(
      decodeSolanaPubkeyRaw(depositAddr),
      decodeSolanaPubkeyRaw(TOKEN_PROGRAM_ID),
      decodeSolanaPubkeyRaw(mint),
    ).address;
    const paid = { digest: digestBytes, destination: destBytes, merchantAmount: 995n, fee: 5n };
    const txWith = (emitter: string, mintBytes: Uint8Array) => ({
      meta: {
        preBalances: [10],
        postBalances: [10],
        logMessages: sweptLogs(emitter, { ...paid, mint: mintBytes }),
      },
      transaction: {
        message: { accountKeys: [{ pubkey: 'Payer' }, { pubkey: TOKEN_PROGRAM_ID }, { pubkey: emitter }] },
      },
    });
    const expectedSol = { ...sol, depositAddress: depositAddr, anchor: SOL_PROGRAM_ID };
    const expectedUsdc = { ...usdc, depositAddress: depositAddr, depositAta, anchor: SOL_PROGRAM_ID };

    expect((await lookUp(SOLANA_SIGNATURE, expectedSol, solanaNode(txWith(SOL_PROGRAM_ID, new Uint8Array(32))))).status).toBe('matched');
    expect((await lookUp(SOLANA_SIGNATURE, expectedSol, solanaNode(txWith('ForgedProgram111111111111111111111111111111', new Uint8Array(32))))).status).toBe('not_seen');
    expect((await lookUp(SOLANA_SIGNATURE, expectedUsdc, solanaNode(txWith(SOL_PROGRAM_ID, decodeSolanaPubkeyRaw(mint))))).status).toBe('matched');
  });

  it('paid SOL, and the payment asks for USDC', async () => {
    const found = await lookUp(SOLANA_SIGNATURE, usdc, solanaNode(solTransfer));

    expect(found.status).toBe('wrong_asset');
    expect(found.explanation).toMatch(/^We found SOL at the payment address on Solana, but this payment asks for USDC\./);
  });

  it('is not called a payment when the USDC is in another token account of the payment address', async () => {
    const found = await lookUp(SOLANA_SIGNATURE, { ...usdc, depositAta: 'MainTokenAccount' }, solanaNode(usdcTransfer));

    expect(found).toMatchObject({
      status: 'wrong_account',
      headline: 'Sent to another token account',
      explanation:
        'This USDC is in another token account of the payment address, and zkpay only counts the main one. It can only go to the recipient. Contact the seller, who can collect it.',
    });
  });

  it.each([
    ['USDC', usdc, { ...usdcTransfer, meta: { preTokenBalances: [usdcBalance], postTokenBalances: [usdcBalance] } }],
    ['SOL', sol, { ...solTransfer, meta: { preBalances: [10, 5], postBalances: [10, 5] } }],
  ])('is not called a payment for the %s that the payment address held before', async (_coin, expected, tx) => {
    expect((await lookUp(SOLANA_SIGNATURE, expected, solanaNode(tx))).status).toBe('not_seen');
  });

  describe('that the first node knows but cannot show', () => {
    const refusesToShow: Nodes = (url, question, signal) =>
      question.method === 'getTransaction' ? tooManyRequests() : solanaNode(null)(url, question, signal);
    const knowsNothing = solanaNode(null, NO_STATUS);

    it.each([
      ['refuses', refusesToShow],
      ['has no balances for it', solanaNode({ ...usdcTransfer, meta: null }, NO_STATUS)],
    ])('is asked of the next one when it %s', async (_case, first) => {
      const nodes: Nodes = (url, ...rest) => (url.startsWith(NODE) ? first : solanaNode(usdcTransfer))(url, ...rest);

      expect((await lookUp(SOLANA_SIGNATURE, usdc, nodes, twoNodes(caip2))).status).toBe('matched');
    });

    it('is not called unknown because the next one has dropped it', async () => {
      const nodes: Nodes = (url, ...rest) => (url.startsWith(NODE) ? refusesToShow : knowsNothing)(url, ...rest);

      expect(await lookUp(SOLANA_SIGNATURE, usdc, nodes, twoNodes(caip2))).toMatchObject({
        status: 'not_seen',
        headline: 'Found on Solana',
        foundNetworkCaip2: caip2,
      });
    });
  });

  it('is not looked for any further when the node answers only half of the question', async () => {
    const nodes: Nodes = (url, question, signal) =>
      question.method === 'getSignatureStatuses' ? tooManyRequests() : solanaNode(usdcTransfer)(url, question, signal);

    expect((await lookUp(SOLANA_SIGNATURE, usdc, nodes)).status).toBe('matched');
  });
});

describe('a Sui digest', () => {
  const coin = '0xdba34672e30cb065b1f93e3ab55318768fd6fef66c15942c9f7cb846e2f900e7::usdc::USDC';
  const deposit = `0x${'0'.repeat(62)}ab`;
  const sui = payment({
    family: 'sui',
    caip2: 'sui:mainnet',
    networkName: 'Sui',
    depositAddress: deposit,
    coin: SUI,
  });
  const usdc = { ...sui, expectedAssetContract: coin, coin: USDC };
  const change = (over = {}) => ({ address: deposit, coinType: coin, amount: '25000000', ...over });
  const EMPTY_OBJECT_CHANGES = { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [] };
  const transaction = (balanceChangesJson: readonly unknown[] | null, over = {}) => ({
    effects: {
      status: 'SUCCESS',
      checkpoint: { sequenceNumber: 42 },
      balanceChangesJson,
      objectChanges: EMPTY_OBJECT_CHANGES,
      ...over,
    },
  });
  const SUI_FIELDS = new Set([
    'transaction',
    'digest',
    'effects',
    'status',
    'checkpoint',
    'sequenceNumber',
    'balanceChangesJson',
    'objectChanges',
    'pageInfo',
    'hasNextPage',
    'endCursor',
    'after',
    'inputState',
    'outputState',
    'owner',
    '__typename',
    'on',
    'ConsensusAddressOwner',
    'address',
    'asMoveObject',
    'events',
    'first',
    '50',
    'nodes',
    'contents',
    'type',
    'repr',
    'bcs',
  ]);
  const suiNode =
    (found: unknown): Nodes =>
    (_url, { query = '' }) => {
      const selection = query.slice(query.indexOf('{'));
      const unknownField = (selection.match(/\w+/g) ?? []).find((field) => !SUI_FIELDS.has(field));
      return Response.json(
        unknownField === undefined
          ? { data: { transaction: found } }
          : { data: null, errors: [{ message: `Unknown field "${unknownField}"` }] },
      );
    };

  it.each([
    ['USDC', usdc, coin],
    ['SUI', sui, `0x${'0'.repeat(63)}2::sui::SUI`],
  ])('paid %s', async (_symbol, expected, coinType) => {
    expect(await lookUp(SUI_DIGEST, expected, suiNode(transaction([change({ coinType })])))).toMatchObject({
      status: 'matched',
      headline: 'Confirmed on Sui',
    });
  });

  it('paid the payment address among the many others of a batch', async () => {
    const others = Array.from({ length: 200 }, (_other, index) => change({ address: `0x${(index + 0x100).toString(16)}` }));

    expect((await lookUp(SUI_DIGEST, usdc, suiNode(transaction([...others, change()])))).status).toBe('matched');
  });

  it('is not called a payment for what left the payment address', async () => {
    const spent = change({ amount: '-25000000' });

    expect((await lookUp(SUI_DIGEST, usdc, suiNode(transaction([spent, change({ address: '0x99' })])))).status).toBe('not_seen');
  });

  it('is pending until a checkpoint holds it', async () => {
    const executed = transaction([change()], { checkpoint: null });

    expect((await lookUp(SUI_DIGEST, usdc, suiNode(executed))).status).toBe('pending');
  });

  it('failed', async () => {
    expect((await lookUp(SUI_DIGEST, usdc, suiNode(transaction([], { status: 'FAILURE' })))).status).toBe('failed');
  });

  it('is left to the block explorer when the nodes have dropped what it did', async () => {
    expect(await lookUp(SUI_DIGEST, usdc, suiNode(transaction(null)))).toMatchObject({
      status: 'not_seen',
      headline: 'Found on Sui',
    });
  });

  it('is not found when no network knows it', async () => {
    expect((await lookUp(SUI_DIGEST, usdc, suiNode(null))).status).toBe('not_found');
  });

  it('counts as a payment when our package reports it, but not when another package does', async () => {
    const { bcs } = await import('@mysten/sui/bcs');
    const { SUI_PACKAGE_ID } = await import('../test/chain-fixtures.ts');
    const SweptEvent = bcs.struct('Swept', {
      registry: bcs.Address,
      deposit: bcs.Address,
      destination: bcs.Address,
      digest: bcs.byteVector(),
      coinType: bcs.string(),
      merchantAmount: bcs.u64(),
      feeAmount: bcs.u64(),
    });
    const encoded = btoa(
      String.fromCharCode(
        ...SweptEvent.serialize({
          registry: `0x${'1'.repeat(64)}`,
          deposit,
          destination: `0x${'d'.padStart(64, '0')}`,
          digest: new Uint8Array(32).fill(1),
          coinType: coin.slice(2),
          merchantAmount: 24_875_000,
          feeAmount: 125_000,
        }).toBytes(),
      ),
    );
    const withEvent = (pkg: string) =>
      transaction([], {
        events: { nodes: [{ contents: { type: { repr: `${pkg}::deposit::Swept` }, bcs: encoded } }] },
      });
    const trusted = { ...usdc, suiPackageId: SUI_PACKAGE_ID };

    expect((await lookUp(SUI_DIGEST, trusted, suiNode(withEvent(SUI_PACKAGE_ID)))).status).toBe('matched');
    expect((await lookUp(SUI_DIGEST, trusted, suiNode(withEvent(`0x${'9'.repeat(64)}`)))).status).toBe('not_seen');
  });

  function encodeCoinBcs(balance: bigint): string {
    const bytes = new Uint8Array(40);
    new DataView(bytes.buffer).setBigUint64(32, balance, true);
    return btoa(String.fromCharCode(...bytes));
  }

  function partyCoinNode(amount: bigint, coinType = coin, owner = deposit) {
    return {
      outputState: {
        owner: { __typename: 'ConsensusAddressOwner', address: { address: owner } },
        asMoveObject: {
          contents: {
            type: { repr: `0x2::coin::Coin<${coinType}>` },
            bcs: encodeCoinBcs(amount),
          },
        },
      },
    };
  }

  it('does not count a pure party-object coin payment as paid', async () => {
    const found = transaction([change({ amount: '25000000' })], {
      objectChanges: {
        pageInfo: { hasNextPage: false, endCursor: null },
        nodes: [partyCoinNode(25_000_000n)],
      },
    });

    expect((await lookUp(SUI_DIGEST, usdc, suiNode(found))).status).toBe('not_seen');
  });

  it('counts a mixed party + normal coin payment only when normal portion is positive', async () => {
    const found = transaction([change({ amount: '30000000' })], {
      objectChanges: {
        pageInfo: { hasNextPage: false, endCursor: null },
        nodes: [partyCoinNode(25_000_000n)],
      },
    });

    expect((await lookUp(SUI_DIGEST, usdc, suiNode(found))).status).toBe('matched');
  });

  it('paginates objectChanges past 50 nodes to detect a party coin on page 2', async () => {
    const first = transaction([change({ amount: '25000000' })], {
      objectChanges: {
        pageInfo: { hasNextPage: true, endCursor: 'cursor-1' },
        nodes: Array.from({ length: 50 }, () => ({})),
      },
    });
    const pagedNode: Nodes = (_url, { query = '' }) =>
      Response.json({
        data: {
          transaction: query.includes('$after')
            ? {
                effects: {
                  objectChanges: {
                    pageInfo: { hasNextPage: false, endCursor: null },
                    nodes: [partyCoinNode(25_000_000n)],
                  },
                },
              }
            : first,
        },
      });

    expect((await lookUp(SUI_DIGEST, usdc, pagedNode)).status).toBe('not_seen');
  });

  it.each([
    [
      'objectChanges is missing',
      transaction([change()], { objectChanges: null }),
    ],
    [
      'a ConsensusAddressOwner Coin has malformed BCS',
      transaction([change()], {
        objectChanges: {
          pageInfo: { hasNextPage: false, endCursor: null },
          nodes: [
            {
              outputState: {
                owner: { __typename: 'ConsensusAddressOwner', address: { address: deposit } },
                asMoveObject: {
                  contents: { type: { repr: `0x2::coin::Coin<${coin}>` }, bcs: btoa('short') },
                },
              },
            },
          ],
        },
      }),
    ],
    [
      'objectChanges claims hasNextPage with no endCursor',
      transaction([change()], {
        objectChanges: {
          pageInfo: { hasNextPage: true, endCursor: null },
          nodes: [],
        },
      }),
    ],
  ])('fails closed to unknown when %s', async (_case, found) => {
    expect(await lookUp(SUI_DIGEST, usdc, suiNode(found))).toMatchObject({
      status: 'not_seen',
      headline: 'Found on Sui',
    });
  });

  it('fails closed to unknown when objectChanges exceeds the 25-page cap', async () => {
    let page = 0;
    const endlessNode: Nodes = () => {
      page += 1;
      return Response.json({
        data: {
          transaction: {
            effects: {
              status: 'SUCCESS',
              checkpoint: { sequenceNumber: 42 },
              balanceChangesJson: [change()],
              objectChanges: {
                pageInfo: { hasNextPage: true, endCursor: `cursor-${String(page)}` },
                nodes: [],
              },
            },
          },
        },
      });
    };

    expect(await lookUp(SUI_DIGEST, usdc, endlessNode)).toMatchObject({
      status: 'not_seen',
      headline: 'Found on Sui',
    });
    expect(page).toBe(25);
  });

  it.each([
    ['reject the question', { data: null, errors: [{ message: 'Unknown field' }] }],
    ['report an error beside an empty answer', { data: { transaction: null }, errors: [{ message: 'Timed out' }] }],
  ])('is not called unknown when the nodes %s', async (_case, answer) => {
    expect((await lookUp(SUI_DIGEST, usdc, () => Response.json(answer))).status).toBe('rpc_error');
  });
});

describe('which nodes are asked', () => {
  const evmNetworks = PAY_REGISTRY.listNetworks().filter(({ family }) => family === 'eip155');
  const mainnets = evmNetworks.filter(({ testnet }) => !testnet);

  it('only those of the payment when they know the transaction', async () => {
    const { nodes, asked } = recorded(evmNode());

    await lookUp(EVM_HASH, payment(), nodes);

    expect(new Set(asked)).toEqual(new Set([NODE]));
  });

  it.each([
    ['the other mainnets', 'a mainnet payment', payment(), mainnets],
    ['every other network', 'a testnet payment', payment({ caip2: 'eip155:84532', networkName: 'Base Sepolia', testnet: true }), evmNetworks],
  ])('%s, all at once, when those of %s do not know it', async (_others, _payment, expected, askedNetworks) => {
    const answers = Promise.withResolvers<undefined>();
    const { nodes, asked } = recorded((url) => (url.startsWith(NODE) ? unknownTx() : answers.promise.then(unknownTx)));

    const lookup = lookUp(EVM_HASH, expected, nodes);
    await vi.waitFor(() => {
      expect(asked).toHaveLength(askedNetworks.length);
    });
    answers.resolve(undefined);
    const { status, headline, explanation } = await lookup;

    expect({ status, headline }).toEqual({ status: 'not_found', headline: 'Transaction not found' });
    for (const { name } of askedNetworks) expect(explanation).toContain(name);
  });

  it('and the payer gets the block explorer of the payment when none of them can find it', async () => {
    expect(await lookUp(EVM_HASH, payment(), unknownTx)).toMatchObject({
      status: 'not_found',
      explanation:
        "We can't find this transaction on Base, Ethereum or BNB Smart Chain. If your wallet or exchange hasn't sent it yet, wait a few minutes and check again. An old one may only be in a block explorer, because our network sources don't keep them all.",
      explorerTxUrl: `https://basescan.org/tx/${EVM_HASH}`,
    });
    expect((await lookUp(EVM_HASH, undefined, unknownTx)).explorerTxUrl).toBeUndefined();
  });

  it('the next one of a network when the first has not seen the transaction yet', async () => {
    const nodes: Nodes = (url, ...rest) => (url.startsWith(SECOND_NODE) ? evmNode()(url, ...rest) : unknownTx());

    expect((await lookUp(EVM_HASH, payment(), nodes, twoNodes('eip155:8453'))).status).toBe('matched');
  });

  it('none of a silent network any longer once another network has found it', async () => {
    const nodes: Nodes = (url, ...rest) => (/base/.test(url) ? evmNode()(url, ...rest) : new Promise<Response>(() => undefined));

    expect(await lookUp(EVM_HASH, undefined, nodes)).toMatchObject({
      status: 'matched',
      headline: expect.stringMatching(/^Confirmed on Base/) as string,
      explanation: 'Open it in the block explorer to see what it did.',
    });
  });

  it('not zkpay, unless the reader allows it', async () => {
    const paidPayment = { payment: { ref: '7W301-Z651K', status: 'paid' } };
    const { nodes, asked } = recorded((url, ...rest) =>
      url.startsWith(API) ? Response.json({ data: [{ payment: null }, paidPayment] }) : evmNode()(url, ...rest),
    );

    expect((await lookUp(EVM_HASH, payment(), nodes)).apiEnrichment).toBeUndefined();
    expect(new Set(asked)).toEqual(new Set([NODE]));

    const allowed = await lookUp(EVM_HASH, payment(), nodes, { apiBaseUrl: API });
    expect(allowed.apiEnrichment).toEqual({ paymentRef: '7W301-Z651K', status: 'paid' });
  });

  it.each([
    ['this payment when the transaction paid several', ['AAAAA-AAAAA', '7W301-Z651K'], '7W301-Z651K'],
    ['no other payment when the transaction did not pay this one', ['AAAAA-AAAAA'], undefined],
  ])('and zkpay answers for %s', async (_which, paid, ref) => {
    const data = paid.map((paymentRef) => ({ payment: { ref: paymentRef, status: 'paid' } }));
    const nodes: Nodes = (url, ...rest) => (url.startsWith(API) ? Response.json({ data }) : evmNode()(url, ...rest));

    const found = await lookUp(EVM_HASH, payment(), nodes, { apiBaseUrl: API, paymentRef: '7W301-Z651K' });

    expect(found.apiEnrichment?.paymentRef).toBe(ref);
  });

  it.each([
    ['refuses', tooManyRequests],
    ['answers something unexpected', () => Response.json({ data: {} })],
  ])('and what the networks said stays when zkpay %s', async (_case, answer) => {
    const nodes: Nodes = (url, ...rest) => (url.startsWith(API) ? answer() : evmNode()(url, ...rest));

    expect((await lookUp(EVM_HASH, payment(), nodes, { apiBaseUrl: API })).status).toBe('matched');
  });
});

describe('when a node does not answer', () => {
  it.each(['eth_getTransactionByHash', 'eth_getTransactionReceipt', 'eth_getBlockByNumber'])(
    'the next one is asked for %s',
    async (refused) => {
      const nodes: Nodes = (url, question, signal) =>
        url.startsWith(NODE) && question.method === refused ? tooManyRequests() : evmNode()(url, question, signal);

      expect((await lookUp(EVM_HASH, payment(), nodes, twoNodes('eip155:8453'))).status).toBe('matched');
    },
  );

  it('because it has dropped the receipts of old transactions, the next one is asked', async () => {
    const withoutReceipts = evmNode({ receipt: null });
    const nodes: Nodes = (url, ...rest) => (url.startsWith(NODE) ? withoutReceipts : evmNode())(url, ...rest);

    expect((await lookUp(EVM_HASH, payment(), nodes, twoNodes('eip155:8453'))).status).toBe('matched');
  });

  it('it has four seconds before the next one is asked', async () => {
    const patience = new AbortController();
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValueOnce(patience.signal);
    const nodes: Nodes = (url, question, signal) =>
      url.startsWith(SECOND_NODE)
        ? evmNode()(url, question, signal)
        : new Promise<Response>((_resolve, reject) => {
            signal.addEventListener('abort', () => {
              reject(new DOMException('Too slow', 'TimeoutError'));
            });
          });

    const lookup = lookUp(EVM_HASH, payment(), nodes, twoNodes('eip155:8453'));
    patience.abort();

    expect((await lookup).status).toBe('matched');
    expect(new Set(timeout.mock.calls.flat())).toEqual(new Set([4_000]));
  });

  it.each([
    ['first', NODE],
    ['last', SECOND_NODE],
  ])('the word of the other one counts, whether the silent one is asked %s or not', async (_order, silent) => {
    const nodes: Nodes = (url) => (url.startsWith(silent) ? tooManyRequests() : unknownTx());

    expect((await lookUp(EVM_HASH, payment(), nodes, twoNodes('eip155:8453'))).status).toBe('not_found');
  });

  it('or its answer makes no sense, the next one is asked', async () => {
    const nodes: Nodes = (url, ...rest) => evmNode({ tx: url.startsWith(NODE) ? { value: '0x' } : {} })(url, ...rest);

    expect((await lookUp(EVM_HASH, payment(), nodes, twoNodes('eip155:8453'))).status).toBe('matched');
  });

  it.each([
    ['only the network of the payment', (url: string) => (url.startsWith(NODE) ? tooManyRequests() : unknownTx())],
    ['any network', tooManyRequests],
  ])('and it was the last one of %s, the payer can choose another source', async (_silent, nodes) => {
    expect(await lookUp(EVM_HASH, payment(), nodes)).toMatchObject({
      status: 'rpc_error',
      headline: "Can't reach Base right now",
      explanation: "We can't tell whether it knows this transaction. Try again in a moment, or choose another network source.",
      explorerTxUrl: `https://basescan.org/tx/${EVM_HASH}`,
    });
  });

  it('and it was the last one of another network, that network is named and the search is incomplete', async () => {
    const nodes: Nodes = (url) => (/bsc|bnb/.test(url) ? tooManyRequests() : unknownTx());

    expect(await lookUp(EVM_HASH, payment(), nodes)).toMatchObject({
      status: 'search_incomplete',
      headline: 'Transaction not found',
      explanation: expect.stringMatching(
        /^We can't find this transaction on Base or Ethereum, and BNB Smart Chain didn't answer\. /,
      ) as string,
    });
  });

  it('and neither does any other in the explorer, which has no other source to offer', async () => {
    expect(await lookUp(EVM_HASH, undefined, tooManyRequests)).toMatchObject({
      status: 'rpc_error',
      headline: "Can't reach the networks right now",
      explanation: 'None of them answered. Check your connection and try again in a moment.',
    });
  });
});

describe('a text that cannot be a transaction of the payment', () => {
  const onSolana = payment({ family: 'solana', caip2: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp', networkName: 'Solana' });

  it.each([
    ['a Solana signature', SOLANA_SIGNATURE, payment(), 'Base', 'a Solana transaction'],
    ['a Sui digest', SUI_DIGEST, onSolana, 'Solana', 'a Sui transaction or a Solana address'],
    ['an EVM hash', EVM_HASH, onSolana, 'Solana', 'a transaction on an EVM network, such as Ethereum, or a Sui address'],
  ])('is named for what it looks like when it is %s, without saying that money was sent', async (_text, hash, expected, network, looksLike) => {
    const { nodes, asked } = recorded(unknownTx);

    expect(await lookUp(hash, expected, nodes)).toMatchObject({
      status: 'invalid_hash',
      headline: `Not a transaction on ${network}`,
      explanation: `It looks like ${looksLike}. If you sent money on another kind of network, zkpay can't find or move it.`,
    });
    expect(asked).toEqual([]);
  });

  it('is refused when it has no such shape at all', async () => {
    expect(await lookUp('not-a-hash', payment(), unknownTx)).toMatchObject({
      status: 'invalid_hash',
      headline: 'Not a recognised transaction hash',
    });
  });
});
