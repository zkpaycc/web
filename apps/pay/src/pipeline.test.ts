import { CORE_TERM_TAGS, FAMILY_CODES, decodeId, encodeId, type IdFields } from '@zkpay/core';
import type { MintedId } from '@zkpay/sdk/mint';
import { EVM_EVENT_TOPICS, schemeConstants as evmSchemeConstants } from '@zkpay/chains/evm';
import { formatSolanaAddress } from '@zkpay/chains/solana';
import { parseSuiAddress } from '@zkpay/chains/sui';
import { pad, type Hex } from 'viem';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  SILENT_READER,
  SOL_DEST,
  SOL_DEVNET_GENESIS,
  SUI_DEST,
  SUI_REGISTRY_1_ID,
  SUI_REGISTRY_ID,
  SUI_ROOT_ID,
  SUI_TESTNET_CHAIN_ID,
  createEip155FixtureReader,
  createSolanaFixtureReader,
  createSuiFixtureReader,
  suiNode,
  suiPublish,
  suiRegistryBcs,
  withLastByteChanged,
} from '../test/chain-fixtures.ts';
import { paymentAnswer } from '../test/payment-answer.ts';
import { BASE, MERCHANT, SOLANA, SUI, SUI_TESTNET, mint } from '../test/payments.ts';
import { everythingOpen, withStatus } from '../test/registries.ts';
import { sweptLogs } from '../test/solana-logs.ts';
import { OTHER_CONTRACTS, SOLANA_DEVNET_PAYMENT, SUI_TESTNET_PAYMENT } from '../test/testnet-payments.ts';
import {
  paymentRequestFor,
  readPaymentTerms,
  readReceivedBalance,
  runPaymentPipeline,
  sumOf,
  type PaymentPipelineResult,
  type PipelineOptions,
  type VerifiedPayment,
} from './pipeline.ts';

const API = 'https://api.example.test';
const SOMEBODY_ELSE = '0x000000000000000000000000000000000000dEaD';
const FAR_AWAY = new Uint8Array(8).fill(0xff);
const UNLISTED_GENESIS = formatSolanaAddress(new Uint8Array(32).fill(5));
const registry = everythingOpen();

const changed = ({ id }: MintedId, changes: Partial<IdFields>): string =>
  encodeId({ ...decodeId(id).fields, ...changes });

function verified(result: PaymentPipelineResult): VerifiedPayment {
  if (!result.ok) throw new Error(`Stopped: ${result.stop.kind}`);
  return result;
}

const onNetwork = ({ deposit }: MintedId, balance = 0n) =>
  createEip155FixtureReader({ deposit: deposit.address, balance });
const zkpayAnswers = (answer: () => Response): Pick<PipelineOptions, 'apiBaseUrl' | 'fetchFn'> => ({
  apiBaseUrl: API,
  fetchFn: () => Promise.resolve(answer()),
});

let onBase: MintedId;
let onSolana: MintedId;
let onSui: MintedId;
beforeAll(async () => {
  [onBase, onSolana, onSui] = await Promise.all([mint(), mint({ network: SOLANA }), mint({ network: SUI })]);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('readPaymentTerms, from the link alone', () => {
  it('knows what a payment asks for, and by which names people know it', () => {
    const reading = readPaymentTerms(` ${onBase.id.toUpperCase()} `);

    if (!reading.ok) throw new Error(reading.stop.kind);
    expect(reading.terms).toMatchObject({
      id: onBase.id,
      digestHex: onBase.digest,
      paymentRef: onBase.ref,
      coin: { symbol: 'USDC', decimals: 6, isNative: false },
      destination: MERCHANT,
      caseSensitive: false,
      display: {
        caip2: BASE,
        networkName: 'Base',
        testnet: false,
        contractAddress: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
      },
    });
  });

  it.each([
    [SOLANA, 'USDC', { symbol: 'USDC', decimals: 6 }, 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', SOL_DEST],
    [SOLANA, 'SOL', { symbol: 'SOL', decimals: 9 }, undefined, SOL_DEST],
    [
      SUI,
      'USDC',
      { symbol: 'USDC', decimals: 6 },
      '0xdba34672e30cb065b1f93e3ab55318768fd6fef66c15942c9f7cb846e2f900e7::usdc::USDC',
      SUI_DEST,
    ],
    [SUI, 'SUI', { symbol: 'SUI', decimals: 9 }, undefined, SUI_DEST],
    ['eip155:56', 'BNB', { symbol: 'BNB', decimals: 18 }, undefined, MERCHANT],
  ])('knows the coin of a payment on %s in %s', async (network, asset, coin, contractAddress, destination) => {
    const { id } = await mint({ network, asset });
    const reading = readPaymentTerms(id);

    if (!reading.ok) throw new Error(reading.stop.kind);
    expect(reading.terms.coin).toEqual({ ...coin, isNative: contractAddress === undefined });
    expect(reading.terms.display.contractAddress).toBe(contractAddress);
    expect(reading.terms.destination).toBe(destination);
  });

  it('gives a network and a token that the registry does not list no name', () => {
    const token = new Uint8Array(20).fill(0x11);
    const id = changed(onBase, {
      networkRef: Uint8Array.of(0x89),
      terms: [{ tag: CORE_TERM_TAGS.asset, value: token }],
    });
    const reading = readPaymentTerms(id);

    if (!reading.ok) throw new Error(reading.stop.kind);
    expect(reading.terms.display).toMatchObject({ caip2: 'eip155:137', networkName: 'eip155:137', testnet: false });
    expect(reading.terms.coin).toEqual({ symbol: undefined, decimals: 0, isNative: false });
    expect(reading.terms.display.contractAddress).toBe(`0x${'11'.repeat(20)}`);
  });

  it.each([
    ['an EVM network', 'eip155', new Uint8Array([0x89]), 18],
    ['another Solana cluster', 'solana', new Uint8Array(32).fill(5), 9],
  ] as const)('counts the coin of %s in its usual units, even if the registry does not list it', (_network, family, networkRef, decimals) => {
    const id = changed(family === 'eip155' ? onBase : onSolana, { networkRef, terms: [] });
    const reading = readPaymentTerms(id);

    if (!reading.ok) throw new Error(reading.stop.kind);
    expect(reading.terms.coin).toEqual({ symbol: undefined, decimals, isNative: true });
  });

  it('stops only the checkout at a term that it must understand and does not', () => {
    const { terms } = decodeId(onBase.id).fields;
    const id = changed(onBase, { terms: [...terms, { tag: 0x80, value: Uint8Array.of(1) }] });

    expect(readPaymentTerms(id)).toMatchObject({ ok: false, stop: { kind: 'unknown_term' } });
    expect(readPaymentTerms(id, 'explorer').ok).toBe(true);
  });

  it('names the scheme of a payment whose address it cannot compute', () => {
    const id = changed(onBase, {
      family: FAMILY_CODES.near,
      networkRef: new TextEncoder().encode('mainnet'),
      anchor: new Uint8Array(32).fill(1),
      destination: new TextEncoder().encode('shop.near'),
      terms: [],
    });

    expect(readPaymentTerms(id)).toMatchObject({
      ok: false,
      stop: { kind: 'unsupported', reason: 'Unsupported scheme near/1' },
    });
  });

  it.each([
    ['damaged', (id: string) => id.slice(0, -1)],
    ['damaged', () => 'hello'],
    ['mixed_case', (id: string) => id.slice(0, -20) + id.slice(-20).toUpperCase()],
  ])('stops at a text that is %s', (kind, spoil) => {
    expect(readPaymentTerms(spoil(onBase.id))).toEqual({ ok: false, stop: { kind } });
  });
});

describe('the payment address', () => {
  it.each([SOLANA_DEVNET_PAYMENT, SUI_TESTNET_PAYMENT])(
    'of a payment on $network is the one that its contract uses',
    async ({ id, deposit, reader }) => {
      expect(await runPaymentPipeline(id, { openReader: () => reader })).toMatchObject({
        ok: true,
        deposit: { address: deposit },
        crossCheck: { kind: 'computed_here' },
      });
    },
  );

  it.each(OTHER_CONTRACTS)(
    'of a payment to another contract on $network is not computed, even if it runs our code',
    async ({ id, reason, reader }) => {
      expect(await runPaymentPipeline(id, { openReader: () => reader })).toMatchObject({
        ok: false,
        stop: { kind: 'anchor_failed', reason },
      });
    },
  );

  it.each([
    ['Solana', () => onSolana, 32, createSolanaFixtureReader({ genesisHash: UNLISTED_GENESIS })],
    ['Sui', () => onSui, 4, createSuiFixtureReader({ chainIdentifier: UNLISTED_GENESIS })],
  ])('is not computed for a copy of our contract on a %s network that we do not list', async (_family, payment, bytes, reader) => {
    const id = changed(payment(), { networkRef: new Uint8Array(bytes).fill(5) });

    expect(await runPaymentPipeline(id, { registry, openReader: () => reader })).toMatchObject({
      ok: false,
      stop: { kind: 'anchor_failed', reason: 'not-listed' },
    });
  });

  it('is still computed for our contract when that takes no new payments', async () => {
    const { id, deposit, reader } = SUI_TESTNET_PAYMENT;
    const options = { registry: withStatus(SUI_TESTNET, 'issuance-closed'), openReader: () => reader };

    expect(await runPaymentPipeline(id, options)).toMatchObject({ ok: true, deposit: { address: deposit } });
  });

  it('accepts an unlisted Sui Registry #1 derived from the listed Root and Package', async () => {
    const id = changed(SUI_TESTNET_PAYMENT.id ? { id: SUI_TESTNET_PAYMENT.id } as MintedId : onSui, {
      anchor: parseSuiAddress(SUI_REGISTRY_1_ID),
    });
    const reader = createSuiFixtureReader({
      chainIdentifier: SUI_TESTNET_CHAIN_ID,
      registryId: SUI_REGISTRY_1_ID,
      registryIndex: 1n,
      rootId: SUI_ROOT_ID,
    });
    const singleRegistry = {
      ...SUI_TESTNET_PAYMENT,
      options: { openReader: () => reader },
    };
    const result = await runPaymentPipeline(id, singleRegistry.options);

    expect(result).toMatchObject({
      ok: true,
      anchor: { constants: { rootId: SUI_ROOT_ID, registryId: SUI_REGISTRY_1_ID } },
    });
  });

  it('rejects a forged Sui Registry BCS whose root does not match', async () => {
    const forged = createSuiFixtureReader({
      chainIdentifier: SUI_TESTNET_CHAIN_ID,
      registryId: SUI_REGISTRY_ID,
      registries: {
        [SUI_REGISTRY_ID]: {
          index: 0n,
          bcs: suiRegistryBcs(SUI_REGISTRY_ID, `0x${'9'.repeat(64)}`, 0n),
        },
      },
    });
    expect(await runPaymentPipeline(SUI_TESTNET_PAYMENT.id, { openReader: () => forged })).toMatchObject({
      ok: false,
      stop: { kind: 'other_contract' },
    });
  });

  it.each([
    ['a Solana program that somebody can still change', () => onSolana, createSolanaFixtureReader({ upgradeable: true })],
    ['a Sui package from another transaction', () => onSui, createSuiFixtureReader({ publish: withLastByteChanged(suiPublish()) })],
    ["somebody else's Sui package with our code", () => onSui, createSuiFixtureReader({ packageId: `0x${'9'.repeat(64)}` })],
  ])('is not computed when the network shows %s', async (_contract, payment, reader) => {
    expect(await runPaymentPipeline(payment().id, { registry, openReader: () => reader })).toMatchObject({
      ok: false,
      stop: { kind: 'other_contract' },
    });
  });

  it('is confirmed by the contract on an EVM network, and by zkpay', async () => {
    const openReader = () => onNetwork(onBase);
    const alone = await runPaymentPipeline(onBase.id, { openReader });
    const withZkpay = await runPaymentPipeline(onBase.id, {
      openReader,
      ...zkpayAnswers(() => Response.json(paymentAnswer(onBase))),
    });

    expect(alone).toMatchObject({ deposit: { address: onBase.deposit.address }, crossCheck: { kind: 'checked' } });
    expect(withZkpay).toMatchObject({ crossCheck: { kind: 'checked' }, apiDegraded: false });
  });

  it.each([
    ['the network has no zkpay contract yet', createEip155FixtureReader(), 'not_deployed'],
    ['the network gives no answer', SILENT_READER, 'unreachable'],
  ])('is unchecked when %s', async (_case, reader, reason) => {
    expect(await runPaymentPipeline(onBase.id, { openReader: () => reader })).toMatchObject({
      ok: true,
      crossCheck: { kind: 'unchecked', reason },
    });
  });

  it('is not confirmed by a source of another EVM network, where our contract has the same address', async () => {
    const answers: Readonly<Record<string, string>> = {
      eth_chainId: '0x38',
      eth_getCode: '0x60',
      eth_call: pad(onBase.deposit.address as Hex),
    };
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) => {
      const { id, method } = JSON.parse(init.body as string) as { readonly id: number; readonly method: string };
      return Promise.resolve(Response.json({ jsonrpc: '2.0', id, result: answers[method] ?? '0x0' }));
    });

    const options = { rpcOverrideUrls: { [BASE]: ['https://bsc.example.test'] } };
    expect(await runPaymentPipeline(onBase.id, options)).toMatchObject({
      crossCheck: { kind: 'unchecked', reason: 'unreachable' },
      rpcDegraded: true,
    });
  });

  it('is vouched for by zkpay alone when the network gives no answer', async () => {
    const zkpay = zkpayAnswers(() => Response.json(paymentAnswer(onBase)));

    expect(await runPaymentPipeline(onBase.id, { openReader: () => SILENT_READER, ...zkpay })).toMatchObject({
      crossCheck: { kind: 'checked' },
      rpcDegraded: true,
    });
  });

  it.each([
    ['names another address', { deposit_address: SOMEBODY_ELSE }],
    ['names no address at all', { deposit_address: 'not-a-valid-address' }],
    ['answers for another payment', { digest: 'ff'.repeat(32) }],
  ])('stops the payer when zkpay %s', async (_case, changes) => {
    const zkpay = zkpayAnswers(() => Response.json(paymentAnswer(onBase, changes)));

    expect(await runPaymentPipeline(onBase.id, { openReader: () => onNetwork(onBase), ...zkpay })).toMatchObject({
      ok: false,
      stop: { kind: 'mismatch', source: 'zkpay', hosts: [] },
    });
  });

  it.each([
    ['does not know the payment', () => new Response(null, { status: 404 }), false],
    ['fails', () => new Response(null, { status: 500 }), true],
    ['answers something else', () => Response.json({ status: 'paid' }), true],
  ])('does not depend on zkpay, which here %s', async (_case, answer, apiDegraded) => {
    expect(
      await runPaymentPipeline(onBase.id, { openReader: () => onNetwork(onBase), ...zkpayAnswers(answer) }),
    ).toMatchObject({ ok: true, apiPayment: null, apiDegraded, crossCheck: { kind: 'checked' } });
  });

  describe('when the sources of the network differ', () => {
    const FIRST = 'https://first.example.test/v1?key=secret';
    const SECOND = 'https://second.example.test/v1?key=secret';
    const THIRD = 'https://third.example.test';

    const answering = (network: string, readers: Readonly<Record<string, unknown>>): PipelineOptions => ({
      rpcOverrideUrls: { [network]: [FIRST, SECOND, THIRD] },
      openReader: (_family, urls) => readers[typeof urls === 'string' ? urls : FIRST],
    });
    const wrong = createEip155FixtureReader({ deposit: SOMEBODY_ELSE });

    it.each([
      ['first', FIRST],
      ['second', SECOND],
      ['third', THIRD],
    ])('takes the %s one for a witness when the others give no answer', async (_which, only) => {
      const silent = { [FIRST]: SILENT_READER, [SECOND]: SILENT_READER, [THIRD]: SILENT_READER };
      const readers = { ...silent, [only]: onNetwork(onBase) };

      expect(await runPaymentPipeline(onBase.id, answering(BASE, readers))).toMatchObject({
        ok: true,
        crossCheck: { kind: 'checked' },
      });
    });

    it('stops the payer, and names the one that disagrees without its key', async () => {
      const readers = { [FIRST]: onNetwork(onBase), [SECOND]: wrong, [THIRD]: onNetwork(onBase) };

      expect(await runPaymentPipeline(onBase.id, answering(BASE, readers))).toMatchObject({
        ok: false,
        stop: { kind: 'mismatch', source: 'network', hosts: ['second.example.test'] },
      });
    });

    describe('on Solana, where each of them is asked about the contract', () => {
      const confirming = createSolanaFixtureReader();
      const upgradeable = createSolanaFixtureReader({ upgradeable: true });
      const onDevnet = createSolanaFixtureReader({ genesisHash: SOL_DEVNET_GENESIS });
      const pay = (first: unknown, second: unknown, third: unknown): Promise<PaymentPipelineResult> =>
        runPaymentPipeline(onSolana.id, {
          registry,
          ...answering(SOLANA, { [FIRST]: first, [SECOND]: second, [THIRD]: third }),
        });

      it.each([
        ['the first one shows', upgradeable, confirming, ['first.example.test']],
        ['the second one shows', confirming, upgradeable, ['second.example.test']],
        ['both show', upgradeable, upgradeable, ['second.example.test', 'first.example.test']],
      ])('stops the payer when %s another contract, and names the source', async (_which, first, second, hosts) => {
        expect(await pay(first, second, confirming)).toMatchObject({ ok: false, stop: { kind: 'other_contract', hosts } });
      });

      it.each([
        ['gives no answer', SILENT_READER],
        ['answers for another network', onDevnet],
      ])('goes on with the others when one %s', async (_problem, useless) => {
        expect((await pay(useless, confirming, SILENT_READER)).ok).toBe(true);
        expect((await pay(useless, useless, confirming)).ok).toBe(true);
        expect(await pay(useless, useless, useless)).toMatchObject({ ok: false, stop: { kind: 'rpc_unreachable' } });
      });
    });
  });
});

describe('a Sui payment read over GraphQL', () => {
  const [FIRST, SECOND] = ['https://first.example.test/graphql', 'https://second.example.test/graphql'];

  it('trusts the package that the publish transaction froze', async () => {
    vi.stubGlobal('fetch', suiNode(() => ({})));
    expect((await runPaymentPipeline(onSui.id, { registry })).ok).toBe(true);
  });

  it('reads receivable Sui coin balances over GraphQL', async () => {
    vi.stubGlobal('fetch', suiNode(() => ({ balance: 20_000_000n })));

    const result = verified(await runPaymentPipeline(onSui.id, { registry }));
    expect(result.balances).toMatchObject([
      { amount: 20_000_000n, parts: { coinObjects: 20_000_000n, addressBalance: 0n } },
    ]);
  });

  it.each([
    ['another transaction', { publish: withLastByteChanged(suiPublish()) }],
    ['another package with our code', { packageId: `0x${'9'.repeat(64)}` }],
  ])('stops the payer when one of two sources returns %s', async (_answer, another) => {
    vi.stubGlobal('fetch', suiNode((url) => (url === SECOND ? another : {})));

    expect(await runPaymentPipeline(onSui.id, { registry, rpcOverrideUrls: { [SUI]: [FIRST, SECOND] } })).toMatchObject({
      ok: false,
      stop: { kind: 'other_contract', hosts: ['second.example.test'] },
    });
  });

  it('reads nothing from a source of another network', async () => {
    const onTestnet = { chainIdentifier: SUI_TESTNET_CHAIN_ID, balance: 7n };
    vi.stubGlobal('fetch', suiNode((url) => (url === FIRST ? onTestnet : { balance: 20_000_000n })));

    const options = { registry, rpcOverrideUrls: { [SUI]: [FIRST, SECOND] } };
    const result = verified(await runPaymentPipeline(onSui.id, options));

    expect(sumOf(result.balances)).toBe(20_000_000n);
  });

  it('needs another source when this one has dropped the publish transaction', async () => {
    vi.stubGlobal('fetch', suiNode(() => ({ publishTransactionPruned: true })));

    expect(await runPaymentPipeline(onSui.id, { registry })).toMatchObject({
      ok: false,
      stop: { kind: 'rpc_unreachable' },
    });
  });
});

describe('what a wallet is asked for', () => {
  const requestOf = async ({ id }: MintedId, reader: unknown, isSuiPayVerified?: boolean): Promise<string> => {
    const payment = verified(await runPaymentPipeline(id, { registry, openReader: () => reader }));
    const request = paymentRequestFor(payment, payment.decoded.terms.amount, isSuiPayVerified);
    return request.kind === 'uri' ? request.uri : request.address;
  };

  it('is the token, the address and the amount on an EVM network', async () => {
    expect(await requestOf(onBase, onNetwork(onBase))).toBe(
      `ethereum:0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913@8453/transfer?address=${onBase.deposit.address}&uint256=25000000`,
    );
  });

  it('is the bare address on Solana, and on Sui until a real wallet has proven more', async () => {
    expect(await requestOf(onSolana, createSolanaFixtureReader())).toBe(onSolana.deposit.address);
    expect(await requestOf(onSui, createSuiFixtureReader())).toBe(onSui.deposit.address);
  });

  it('never names a Sui registry, which could keep the money away from the payment address', async () => {
    const request = await requestOf(onSui, createSuiFixtureReader(), true);

    expect(request).toMatch(/^sui:pay\?/);
    expect(request).toContain(onSui.deposit.address);
    expect(request).not.toMatch(/registry=/i);
  });

  it('is the amount that the payer still has to send, when that is another one', async () => {
    const payment = verified(await runPaymentPipeline(onBase.id, { openReader: () => onNetwork(onBase) }));

    expect(paymentRequestFor(payment, 5_000_000n)).toMatchObject({ uri: expect.stringMatching(/&uint256=5000000$/) as string });
  });
});

describe('what the page knows of the network', () => {
  it('is whether the recipient can take the money, even for a price hold that ends in ages', async () => {
    const { terms } = decodeId(onBase.id).fields;
    const id = changed(onBase, { terms: [...terms, { tag: CORE_TERM_TAGS.quoteExpiry, value: FAR_AWAY }] });

    expect(await runPaymentPipeline(id, { openReader: () => createEip155FixtureReader() })).toMatchObject({
      ok: true,
      destinationCheck: { status: 'accepted' },
      decoded: { terms: { quoteExpiry: 2n ** 64n - 1n } },
    });
  });

  it('is the balance of the payment address, now and later', async () => {
    let balance = 5_000_000n;
    const reader = {
      ...onNetwork(onBase),
      call: (request: Parameters<ReturnType<typeof onNetwork>['call']>[0]) => onNetwork(onBase, balance).call(request),
    };
    const payment = verified(await runPaymentPipeline(onBase.id, { openReader: () => reader }));
    expect(sumOf(payment.balances)).toBe(5_000_000n);

    balance = 25_000_000n;
    expect(await readReceivedBalance(payment)).toBe(25_000_000n);
  });

  it('is still to be trusted when the node only refuses to try the recipient', async () => {
    const node = onNetwork(onBase, 5_000_000n);
    const call: typeof node.call = (request) =>
      request.stateOverride === undefined ? node.call(request) : Promise.reject(new Error('state overrides are not supported'));

    expect(await runPaymentPipeline(onBase.id, { openReader: () => ({ ...node, call }) })).toMatchObject({
      destinationCheck: { status: 'unchecked' },
      balances: [{ amount: 5_000_000n }],
      rpcDegraded: false,
    });
  });

  it('says that the balance is missing when only that has no answer', async () => {
    const payment = await mint({ asset: 'ETH' });
    const reader = { ...onNetwork(payment), getBalance: () => Promise.reject(new Error('timeout')) };

    expect(await runPaymentPipeline(payment.id, { openReader: () => reader })).toMatchObject({
      ok: true,
      crossCheck: { kind: 'checked' },
      balances: [],
      rpcDegraded: true,
    });
  });

  it.each(['USDC', 'ETH'])('is no balance of %s when it gives no answer, instead of a zero', async (asset) => {
    const { id } = await mint({ asset });
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('', { status: 503 })));

    expect(await runPaymentPipeline(id)).toMatchObject({ ok: true, balances: [], rpcDegraded: true });
  });
});

describe('a payment that was forwarded, read without zkpay', () => {
  it('is counted from the logs of the EVM contract', async () => {
    const { encodeAbiParameters } = await import('viem');
    const data = encodeAbiParameters(
      [{ type: 'bytes32' }, { type: 'uint256' }, { type: 'uint256' }, { type: 'bool' }],
      [`0x${'01'.repeat(32)}`, 24_875_000n, 125_000n, true],
    );
    const fetchFn: typeof fetch = (_url, init) => {
      const { method } = JSON.parse((init?.body ?? '{}') as string) as { method?: string };
      if (method === 'eth_getLogs') {
        const asset = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913' as Hex;
        return Promise.resolve(
          Response.json({
            jsonrpc: '2.0',
            id: 1,
            result: [
              {
                address: evmSchemeConstants().factory,
                topics: [EVM_EVENT_TOPICS.swept, pad(onBase.deposit.address as Hex), pad(asset), pad(MERCHANT)],
                data,
              },
            ],
          }),
        );
      }
      return Promise.resolve(Response.json({ jsonrpc: '2.0', id: 1, result: null }));
    };

    const payment = verified(
      await runPaymentPipeline(onBase.id, {
        apiBaseUrl: null,
        openReader: () => onNetwork(onBase, 0n),
        fetchFn,
        readSweptHistory: true,
      }),
    );
    expect(sumOf(payment.balances)).toBe(0n);
    expect(payment.historicalSweptTotal).toBe(25_000_000n);
    expect(await readReceivedBalance(payment, fetchFn)).toBe(25_000_000n);
  });

  it('is counted from the logs of the Solana program', async () => {
    const { SOL_DEST, SOL_PROGRAM_ID, createSolanaFixtureReader } = await import('../test/chain-fixtures.ts');
    const { SOLANA } = await import('../test/payments.ts');
    const { decodeId, digest } = await import('@zkpay/core');
    const { decodeSolanaPubkeyRaw, deriveSolanaDepositPda } = await import('@zkpay/chains/solana');
    const paymentId = await mint({ network: SOLANA, asset: 'SOL', amount: 2_000_000n });
    const digestBytes = digest(decodeId(paymentId.id).payload);
    const destBytes = decodeSolanaPubkeyRaw(SOL_DEST);
    const deposit = deriveSolanaDepositPda(decodeSolanaPubkeyRaw(SOL_PROGRAM_ID), destBytes, digestBytes).address;
    const logMessages = sweptLogs(SOL_PROGRAM_ID, {
      digest: digestBytes,
      destination: destBytes,
      merchantAmount: 1_990_000n,
      fee: 10_000n,
    });
    const fetchFn: typeof fetch = (_url, init) => {
      const { method } = JSON.parse((init?.body ?? '{}') as string) as { method?: string };
      if (method === 'getSignaturesForAddress') {
        return Promise.resolve(Response.json({ jsonrpc: '2.0', id: 1, result: [{ signature: 'sig1', err: null }] }));
      }
      if (method === 'getTransaction') {
        return Promise.resolve(
          Response.json({
            jsonrpc: '2.0',
            id: 1,
            result: {
              meta: {
                err: null,
                logMessages,
              },
            },
          }),
        );
      }
      return Promise.resolve(Response.json({ jsonrpc: '2.0', id: 1, result: null }));
    };

    const verifiedSol = verified(
      await runPaymentPipeline(paymentId.id, {
        apiBaseUrl: null,
        registry,
        openReader: () => createSolanaFixtureReader(),
        fetchFn,
        readSweptHistory: true,
      }),
    );
    expect(verifiedSol.deposit.address).toBe(deposit);
    expect(sumOf(verifiedSol.balances)).toBe(0n);
    expect(verifiedSol.historicalSweptTotal).toBe(2_000_000n);
    expect(await readReceivedBalance(verifiedSol, fetchFn)).toBe(2_000_000n);
  });

  it('is counted from the events of the Sui package', async () => {
    const { bcs } = await import('@mysten/sui/bcs');
    const { SUI_DEST, SUI_PACKAGE_ID, SUI_REGISTRY_ID, createSuiFixtureReader } = await import('../test/chain-fixtures.ts');
    const { SUI } = await import('../test/payments.ts');
    const { decodeId, digestHex } = await import('@zkpay/core');
    const { hexToBytes } = await import('viem');
    const paymentId = await mint({ network: SUI, asset: 'SUI', amount: 1_000_000_000n });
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
          registry: SUI_REGISTRY_ID,
          deposit: paymentId.deposit.address,
          destination: SUI_DEST,
          digest: hexToBytes(`0x${digestHex(decodeId(paymentId.id).payload)}`),
          coinType: `${'0'.repeat(63)}2::sui::SUI`,
          merchantAmount: 995_000_000,
          feeAmount: 5_000_000,
        }).toBytes(),
      ),
    );
    const fetchFn: typeof fetch = (_url, init) => {
      const body = (init?.body ?? '') as string;
      if (body.includes('events(filter:')) {
        return Promise.resolve(
          Response.json({
            data: {
              events: {
                pageInfo: { hasNextPage: false, endCursor: null },
                edges: [
                  {
                    node: {
                      contents: {
                        type: { repr: `${SUI_PACKAGE_ID}::deposit::Swept` },
                        bcs: encoded,
                      },
                    },
                  },
                ],
              },
            },
          }),
        );
      }
      return Promise.resolve(Response.json({ data: {} }));
    };

    const verifiedSui = verified(
      await runPaymentPipeline(paymentId.id, {
        apiBaseUrl: null,
        registry,
        openReader: () => createSuiFixtureReader(),
        fetchFn,
        readSweptHistory: true,
      }),
    );
    expect(sumOf(verifiedSui.balances)).toBe(0n);
    expect(verifiedSui.historicalSweptTotal).toBe(1_000_000_000n);
    expect(await readReceivedBalance(verifiedSui, fetchFn)).toBe(1_000_000_000n);
  });

  it('reports zero balance for a Sui deposit that holds only a party coin', async () => {
    const { createSuiFixtureReader } = await import('../test/chain-fixtures.ts');
    const { SUI } = await import('../test/payments.ts');
    const paymentId = await mint({ network: SUI, asset: 'SUI', amount: 7_000n });
    const partyOnlyReader = {
      ...createSuiFixtureReader(),
      getBalance: () =>
        Promise.resolve({ totalBalance: 7_000n, coinObjectsBalance: 7_000n, addressBalance: 0n }),
      listCoins: () => Promise.resolve([]),
    };

    const verifiedSui = verified(
      await runPaymentPipeline(paymentId.id, {
        apiBaseUrl: null,
        registry,
        openReader: () => partyOnlyReader,
      }),
    );
    expect(sumOf(verifiedSui.balances)).toBe(0n);
  });
});
