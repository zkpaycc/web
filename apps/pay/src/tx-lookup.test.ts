import { afterEach, describe, expect, it, vi } from 'vitest';
import { PAY_REGISTRY } from './rpc.ts';
import { classifyTxHash, lookupTransaction, type TxLookupExpectedContext, type TxLookupOptions, type TxLookupResult } from './tx-lookup.ts';

const EVM_HASH = `0x${'ab'.repeat(32)}`;
const SOLANA_SIGNATURE = '5'.repeat(88);
const SUI_DIGEST = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';

const DEPOSIT = '0x9f3a6c1e5b7d2048aa61c3f09e4d7b12aa61c3f0';
const SOMEBODY_ELSE = '0x1234567890123456789012345678901234567890';
const CONTRACT = '0x40a2accbd92bca938b02010e17a5b8929b49130d';
const BASE_USDC = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913';
const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const TRANSFER_BLOCK = 100;

const NODE = 'https://node.test';
const SECOND_NODE = 'https://second.test';
const API = 'https://api.example.test';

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
  /** What the payment address holds after a block. Other blocks can't be read. */
  readonly balances?: Readonly<Record<number, bigint>>;
}

function evmNode({ tx, receipt, blocks = { safe: TRANSFER_BLOCK }, balances = {} }: EvmScene = {}): Nodes {
  return (_url, { method, params }) => {
    if (method === 'eth_getBalance') {
      const balance = balances[Number(params[1])];
      return balance === undefined ? Response.json({ error: { message: 'missing trie node' } }) : result(`0x${balance.toString(16)}`);
    }
    if (method === 'eth_getBlockByNumber') {
      const height = { latest: 10_000, ...blocks }[params[0] as string];
      return result(height === undefined ? null : { number: hex(height) });
    }
    if (method === 'eth_getTransactionByHash') {
      return result({ to: DEPOSIT, value: '0x1', input: '0x', blockNumber: hex(TRANSFER_BLOCK), ...tx });
    }
    return result(receipt === null ? null : { status: '0x1', blockNumber: hex(TRANSFER_BLOCK), logs: [], ...receipt });
  };
}

function word(value: string): string {
  return `0x${value.padStart(64, '0')}`;
}

function tokenTransfer(to: string, token = BASE_USDC, data = word('5')): Readonly<Record<string, unknown>> {
  return { address: token, topics: [TRANSFER_TOPIC, word('0'), word(to.slice(2))], data };
}

function payment(over: Partial<TxLookupExpectedContext> = {}): TxLookupExpectedContext {
  return {
    id: 'zkpay1test',
    family: 'eip155',
    caip2: 'eip155:8453',
    networkName: 'Base',
    testnet: false,
    depositAddress: DEPOSIT,
    destinationAddress: '0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc',
    expectedSymbol: 'ETH',
    ...over,
  };
}

const USDC_PAYMENT = payment({ expectedAssetContract: BASE_USDC, expectedSymbol: 'USDC' });

function lookUp(
  hash: string,
  expected: TxLookupExpectedContext | undefined,
  nodes: Nodes,
  over: TxLookupOptions = {},
): Promise<TxLookupResult> {
  return lookupTransaction(hash, {
    ...(expected === undefined ? {} : { expected, rpcOverrideUrls: { [expected.caip2]: [NODE] } }),
    apiBaseUrl: null,
    fetchFn: fetchFrom(nodes),
    ...over,
  });
}

/** The network of the payment has two nodes, asked in this order. */
function twoNodes(caip2: string): TxLookupOptions {
  return { rpcOverrideUrls: { [caip2]: [NODE, SECOND_NODE] } };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('classifyTxHash', () => {
  it.each([
    ['eip155', EVM_HASH],
    ['solana', SOLANA_SIGNATURE],
    ['sui', SUI_DIGEST],
    [null, EVM_HASH.slice(2)],
    [null, 'not-a-hash'],
  ])('reads %s from the shape of %s', (family, hash) => {
    expect(classifyTxHash(hash)).toBe(family);
  });
});

it('knows how every network of the registry says that a transaction is final', () => {
  const policies = PAY_REGISTRY.listNetworks().map(({ family, finality }) => `${family} ${finality.kind}`);

  expect(new Set(policies)).toEqual(new Set(['eip155 tag', 'solana commitment', 'sui checkpoint']));
});

describe.each([
  ['eip155:1', 'Ethereum', 'finalized'],
  ['eip155:56', 'BNB Smart Chain', 'finalized'],
  ['eip155:8453', 'Base', 'safe'],
])('a transfer on %s (%s)', (caip2, networkName, tag) => {
  const expected = payment({ caip2, networkName });

  it(`is pending until the "${tag}" block has reached it, as zkpay counts it`, async () => {
    expect(await lookUp(EVM_HASH, expected, evmNode({ blocks: { [tag]: TRANSFER_BLOCK - 1 } }))).toMatchObject({
      status: 'pending',
      headline: `Pending on ${networkName}`,
      explanation: `Pending on ${networkName}, confirming.`,
    });
  });

  it(`is confirmed once the "${tag}" block has reached it`, async () => {
    expect(await lookUp(EVM_HASH, expected, evmNode({ blocks: { [tag]: TRANSFER_BLOCK } }))).toMatchObject({
      status: 'matched',
      headline: `Confirmed on ${networkName}`,
      explanation: `Your ETH transfer reached the payment address on ${networkName} and can only move to the recipient.`,
    });
  });

  it(`is pending when no node knows the "${tag}" block`, async () => {
    expect((await lookUp(EVM_HASH, expected, evmNode({ blocks: {} }))).status).toBe('pending');
  });
});

describe('an EVM transaction', () => {
  it('is pending while no block holds it', async () => {
    const nodes = evmNode({ tx: { blockNumber: null }, receipt: null });

    expect((await lookUp(EVM_HASH, payment(), nodes)).status).toBe('pending');
  });

  it.each([
    ['the payment', payment(), 'check whether it paid 0x9f3a...c3f0.'],
    ['the explorer', undefined, 'check what it did.'],
  ])('is unclear to %s when every node has dropped its receipt', async (_place, expected, advice) => {
    const found = await lookUp(EVM_HASH, expected, evmNode({ receipt: null }));

    expect(found).toMatchObject({ status: 'unclear', headline: "We can't tell where this one went" });
    expect(found.explanation).toContain(advice);
  });

  it('failed, so the money is still in the wallet', async () => {
    const found = await lookUp(EVM_HASH, payment(), evmNode({ receipt: { status: '0x0' } }));

    expect(found.status).toBe('failed');
    expect(found.explanation).toContain("Your money didn't leave your wallet");
  });

  it('paid the token that the payment asks for', async () => {
    const nodes = evmNode({ tx: { to: BASE_USDC, value: '0x0', input: '0xa9059cbb' }, receipt: { logs: [tokenTransfer(DEPOSIT)] } });

    expect((await lookUp(EVM_HASH, USDC_PAYMENT, nodes)).status).toBe('matched');
  });

  it.each([
    ['ETH', evmNode()],
    ['another coin (0x40a2...130d)', evmNode({ tx: { to: CONTRACT, value: '0x0', input: '0xa9059cbb' }, receipt: { logs: [tokenTransfer(DEPOSIT, CONTRACT)] } })],
  ])('paid %s instead of USDC', async (coin, nodes) => {
    const found = await lookUp(EVM_HASH, USDC_PAYMENT, nodes);

    expect(found.status).toBe('wrong_asset');
    expect(found.explanation).toContain(`We found ${coin} instead of USDC on Base.`);
  });

  it.each([
    ['a transfer of zero, as spam sends it', word('0')],
    ['an NFT, whose transfer has no amount', '0x'],
  ])('did not pay when it only holds %s', async (_case, data) => {
    const logs = [tokenTransfer(DEPOSIT, BASE_USDC, data), tokenTransfer(SOMEBODY_ELSE)];
    const nodes = evmNode({ tx: { to: CONTRACT, value: '0x0', input: '0x12' }, receipt: { logs } });

    expect((await lookUp(EVM_HASH, USDC_PAYMENT, nodes)).status).toBe('wrong_address');
  });

  it('went to another address', async () => {
    expect(await lookUp(EVM_HASH, payment(), evmNode({ tx: { to: SOMEBODY_ELSE } }))).toMatchObject({
      status: 'wrong_address',
      explanation: "This went to 0x1234...7890, not the payment address. zkpay can't move it.",
    });
  });

  it('paid several other addresses, so none of them is named', async () => {
    const logs = [tokenTransfer(SOMEBODY_ELSE), tokenTransfer(CONTRACT)];
    const nodes = evmNode({ tx: { to: CONTRACT, value: '0x0', input: '0x12' }, receipt: { logs } });

    expect(await lookUp(EVM_HASH, USDC_PAYMENT, nodes)).toMatchObject({
      status: 'wrong_address',
      explanation: "None of it went to the payment address. zkpay can't move it.",
    });
  });

  it('paid the payment address on another network', async () => {
    const onEthereum = evmNode({ blocks: { finalized: TRANSFER_BLOCK } });
    const nodes: Nodes = (url, ...rest) => (/eth/.test(new URL(url).hostname) ? onEthereum(url, ...rest) : unknownTx());

    const found = await lookUp(EVM_HASH, payment(), nodes);

    expect(found).toMatchObject({ status: 'wrong_network', foundNetworkCaip2: 'eip155:1', headline: 'Sent on Ethereum instead of Base' });
    expect(found.explanation.toLowerCase()).not.toContain('safe');
  });
});

describe('ETH that a contract sends, such as a Safe or the batch of an exchange', () => {
  const throughContract = { to: CONTRACT, value: '0x5', input: '0x6a761202' };
  const before = TRANSFER_BLOCK - 1;

  it('reached the payment address when its balance grew in that block', async () => {
    const nodes = evmNode({ tx: throughContract, balances: { [before]: 0n, [TRANSFER_BLOCK]: 5n } });

    expect((await lookUp(EVM_HASH, payment(), nodes)).status).toBe('matched');
  });

  it('is the wrong coin for a USDC payment, and not called lost', async () => {
    const nodes = evmNode({ tx: throughContract, balances: { [before]: 0n, [TRANSFER_BLOCK]: 5n } });

    expect((await lookUp(EVM_HASH, USDC_PAYMENT, nodes)).status).toBe('wrong_asset');
  });

  it('went elsewhere when that balance stayed the same, and the contract is not named as the recipient', async () => {
    const nodes = evmNode({ tx: throughContract, balances: { [before]: 5n, [TRANSFER_BLOCK]: 5n } });

    expect(await lookUp(EVM_HASH, payment(), nodes)).toMatchObject({
      status: 'wrong_address',
      explanation: "None of it went to the payment address. zkpay can't move it.",
    });
  });

  it('asks the next node for the balance when the first one no longer has that block', async () => {
    const pruned = evmNode({ tx: throughContract });
    const archive = evmNode({ tx: throughContract, balances: { [before]: 0n, [TRANSFER_BLOCK]: 5n } });
    const nodes: Nodes = (url, ...rest) => (url.startsWith(NODE) ? pruned : archive)(url, ...rest);

    expect((await lookUp(EVM_HASH, payment(), nodes, twoNodes('eip155:8453'))).status).toBe('matched');
  });

  it.each([
    ['ETH', payment()],
    ['USDC', USDC_PAYMENT],
  ])('can be anywhere when no node has that block, so a payer of %s is sent to the block explorer', async (_coin, expected) => {
    expect(await lookUp(EVM_HASH, expected, evmNode({ tx: throughContract }))).toMatchObject({
      status: 'unclear',
      headline: "We can't tell where this one went",
      explanation:
        "We found it on Base, but we can't see every transfer inside it. Open it in the block explorer to check whether it paid 0x9f3a...c3f0.",
      explorerTxUrl: `https://basescan.org/tx/${EVM_HASH}`,
    });
  });

  it('can have arrived when that balance shrank, because a forward in the same block hides it', async () => {
    const nodes = evmNode({ tx: throughContract, balances: { [before]: 5n, [TRANSFER_BLOCK]: 0n } });

    expect((await lookUp(EVM_HASH, payment(), nodes)).status).toBe('unclear');
  });

  it('does not make a USDC transfer to somebody else unclear', async () => {
    const nodes = evmNode({ tx: { to: BASE_USDC, value: '0x0', input: '0xa9059cbb' }, receipt: { logs: [tokenTransfer(SOMEBODY_ELSE)] } });

    expect(await lookUp(EVM_HASH, USDC_PAYMENT, nodes)).toMatchObject({
      status: 'wrong_address',
      explanation: "This went to 0x1234...7890, not the payment address. zkpay can't move it.",
    });
  });
});

describe('a Solana signature', () => {
  const caip2 = 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp';
  const mint = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
  const sol = payment({ family: 'solana', caip2, networkName: 'Solana', depositAddress: 'Deposit', expectedSymbol: 'SOL' });
  const usdc = { ...sol, depositAta: 'DepositTokenAccount', expectedAssetContract: mint, expectedSymbol: 'USDC' };
  const solTransfer = {
    meta: { preBalances: [10, 0], postBalances: [4, 5] },
    transaction: { message: { accountKeys: [{ pubkey: 'Payer' }, { pubkey: 'Deposit' }] } },
  };
  const usdcTransfer = {
    meta: { postTokenBalances: [{ accountIndex: 0, mint, owner: 'Deposit', uiTokenAmount: { amount: '5' } }] },
    transaction: { message: { accountKeys: ['DepositTokenAccount'] } },
  };
  const status = (confirmationStatus: string, err: unknown = null): unknown => ({ value: [{ err, confirmationStatus }] });
  const solanaNode =
    (tx: unknown, statuses = status('finalized')): Nodes =>
    (_url, { method }) =>
      result(method === 'getTransaction' ? tx : statuses);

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
    expect(await lookUp(SOLANA_SIGNATURE, sol, solanaNode(null, status('confirmed')))).toMatchObject({
      status: 'pending',
      explanation: 'Pending on Solana, confirming.',
    });
  });

  it('failed', async () => {
    const err = { InstructionError: [] };
    const failedTransfer = { ...solTransfer, meta: { ...solTransfer.meta, err } };

    expect((await lookUp(SOLANA_SIGNATURE, sol, solanaNode(failedTransfer))).status).toBe('failed');
    expect((await lookUp(SOLANA_SIGNATURE, sol, solanaNode(null, status('confirmed', err)))).status).toBe('failed');
  });

  it('paid SOL instead of USDC', async () => {
    const found = await lookUp(SOLANA_SIGNATURE, usdc, solanaNode(solTransfer));

    expect(found.status).toBe('wrong_asset');
    expect(found.explanation).toContain('We found SOL instead of USDC on Solana.');
  });

  it('is not called a payment when the USDC is in another token account of the payment address', async () => {
    const found = await lookUp(SOLANA_SIGNATURE, { ...usdc, depositAta: 'MainTokenAccount' }, solanaNode(usdcTransfer));

    expect(found).toMatchObject({
      status: 'wrong_account',
      headline: 'Sent to another token account',
      explanation:
        "This USDC is in another token account of the payment address, and zkpay only counts the main one. It can still only go to the recipient. Contact the seller, who can collect it.",
    });
  });

  it('went to another address', async () => {
    const found = await lookUp(SOLANA_SIGNATURE, { ...usdc, depositAddress: 'Other', depositAta: 'OtherTokenAccount' }, solanaNode(usdcTransfer));

    expect(found).toMatchObject({ status: 'wrong_address', explanation: "This went to Deposit, not the payment address. zkpay can't move it." });
  });

  describe('that the first node knows but cannot show', () => {
    const refusesToShow: Nodes = (url, question, signal) =>
      question.method === 'getTransaction' ? tooManyRequests() : solanaNode(null)(url, question, signal);
    const knowsNothing = solanaNode(null, { value: [null] });

    it.each([
      ['refuses', refusesToShow],
      ['has no balances for it', solanaNode({ ...usdcTransfer, meta: null })],
    ])('is asked of the next one when it %s', async (_case, first) => {
      const nodes: Nodes = (url, ...rest) => (url.startsWith(NODE) ? first : solanaNode(usdcTransfer))(url, ...rest);

      expect((await lookUp(SOLANA_SIGNATURE, usdc, nodes, twoNodes(caip2))).status).toBe('matched');
    });

    it('is not called unknown because the next one has dropped it', async () => {
      const nodes: Nodes = (url, ...rest) => (url.startsWith(NODE) ? refusesToShow : knowsNothing)(url, ...rest);

      expect(await lookUp(SOLANA_SIGNATURE, usdc, nodes, twoNodes(caip2))).toMatchObject({
        status: 'unclear',
        foundNetworkCaip2: caip2,
        explanation:
          "We found it on Solana, but we can't see every transfer inside it. Open it in the block explorer to check whether it paid Deposit.",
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
  const usdc = payment({
    family: 'sui',
    caip2: 'sui:mainnet',
    networkName: 'Sui',
    depositAddress: deposit,
    expectedAssetContract: coin,
    expectedSymbol: 'USDC',
  });
  const paid = (coinType: string, address = deposit) => ({ owner: { address }, coinType: { repr: coinType }, amount: '25000000' });
  const transaction = (nodes: readonly unknown[], over = {}, hasNextPage = false) => ({
    effects: { status: 'SUCCESS', checkpoint: { sequenceNumber: 42 }, balanceChanges: { nodes, pageInfo: { hasNextPage } }, ...over },
  });
  /** Sui's nodes answer 200 with `data: null` when a query names a field that they don't have. */
  const suiNode =
    (found: unknown): Nodes =>
    (_url, { query = '' }) =>
      Response.json(/\btransaction\(digest: \$digest\)/.test(query) ? { data: { transaction: found } } : { data: null, errors: [{}] });

  it.each([
    ['USDC', usdc, coin],
    ['SUI', payment({ ...usdc, expectedAssetContract: '0x2::sui::SUI', expectedSymbol: 'SUI' }), `0x${'0'.repeat(63)}2::sui::SUI`],
  ])('paid %s', async (_symbol, expected, coinType) => {
    expect(await lookUp(SUI_DIGEST, expected, suiNode(transaction([paid(coinType)])))).toMatchObject({
      status: 'matched',
      headline: 'Confirmed on Sui',
    });
  });

  it('is pending until a checkpoint holds it', async () => {
    const executed = transaction([paid(coin)], { checkpoint: null });

    expect((await lookUp(SUI_DIGEST, usdc, suiNode(executed))).status).toBe('pending');
  });

  it('failed', async () => {
    expect((await lookUp(SUI_DIGEST, usdc, suiNode(transaction([], { status: 'FAILURE' })))).status).toBe('failed');
  });

  it.each([
    ['SUI', '0x2::sui::SUI'],
    ['USDC', coin],
  ])('that sent %s to somebody else is only unclear when it holds more transfers than one answer lists', async (_symbol, coinType) => {
    const toSomebodyElse = [paid(coinType, '0x99')];

    expect((await lookUp(SUI_DIGEST, usdc, suiNode(transaction(toSomebodyElse)))).status).toBe('wrong_address');
    expect((await lookUp(SUI_DIGEST, usdc, suiNode(transaction(toSomebodyElse, {}, true)))).status).toBe('unclear');
  });

  it('is not found when no network knows it', async () => {
    expect((await lookUp(SUI_DIGEST, usdc, suiNode(null))).status).toBe('not_found');
  });

  it('is not called unknown when the nodes reject the question', async () => {
    const nodes: Nodes = () => Response.json({ data: null, errors: [{ message: 'Unknown field' }] });

    expect((await lookUp(SUI_DIGEST, usdc, nodes)).status).toBe('rpc_error');
  });
});

describe('which nodes are asked', () => {
  it('only those of the payment when they know the transaction', async () => {
    const { nodes, asked } = recorded(evmNode());

    await lookUp(EVM_HASH, payment(), nodes);

    expect(new Set(asked)).toEqual(new Set([NODE]));
  });

  it('the other networks all at once when those do not know it', async () => {
    const others = PAY_REGISTRY.listNetworks().filter(({ family, caip2 }) => family === 'eip155' && caip2 !== 'eip155:8453');
    const answers = Promise.withResolvers<undefined>();
    const { nodes, asked } = recorded((url) => (url.startsWith(NODE) ? unknownTx() : answers.promise.then(unknownTx)));

    const lookup = lookUp(EVM_HASH, payment(), nodes);
    await vi.waitFor(() => {
      expect(asked).toHaveLength(1 + others.length);
    });
    answers.resolve(undefined);

    expect(await lookup).toMatchObject({ status: 'not_found', headline: 'Transaction not found yet' });
  });

  it('the next one of a network when the first has not seen the transaction yet', async () => {
    const nodes: Nodes = (url, ...rest) => (url.startsWith(SECOND_NODE) ? evmNode()(url, ...rest) : unknownTx());

    expect((await lookUp(EVM_HASH, payment(), nodes, twoNodes('eip155:8453'))).status).toBe('matched');
  });

  it('none of a silent network any longer once another network has found it', async () => {
    const nodes: Nodes = (url, ...rest) => (/base/.test(url) ? evmNode()(url, ...rest) : new Promise<Response>(() => undefined));

    expect((await lookUp(EVM_HASH, undefined, nodes)).headline).toMatch(/^Confirmed on Base/);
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

  it('its network is named, instead of saying that nobody knows the transaction', async () => {
    const nodes: Nodes = (url) => (url.startsWith(NODE) ? tooManyRequests() : unknownTx());

    expect(await lookUp(EVM_HASH, payment(), nodes)).toMatchObject({
      status: 'rpc_error',
      headline: "Base didn't answer",
      explanation: 'No other network knows this transaction. Try again in a moment, or choose another network source.',
    });
  });

  it('and neither does any other, no network can be reached', async () => {
    expect(await lookUp(EVM_HASH, payment(), tooManyRequests)).toMatchObject({
      status: 'rpc_error',
      headline: "Can't reach network RPCs right now",
    });
  });

  it('or its answer makes no sense, the next one is asked', async () => {
    const nodes: Nodes = (url, ...rest) => evmNode({ tx: url.startsWith(NODE) ? { value: '0x' } : {} })(url, ...rest);

    expect((await lookUp(EVM_HASH, payment(), nodes, twoNodes('eip155:8453'))).status).toBe('matched');
  });
});

it('tells a payer that a Solana transaction cannot be found or moved when the payment is on Base', async () => {
  const { nodes, asked } = recorded(unknownTx);

  expect(await lookUp(SOLANA_SIGNATURE, payment(), nodes)).toMatchObject({
    status: 'wrong_network',
    headline: 'Sent on another kind of network',
    explanation: "This looks like a Solana transaction, but the payment is on Base. zkpay can't find or move money sent on another kind of network.",
  });
  expect(asked).toEqual([]);
});
