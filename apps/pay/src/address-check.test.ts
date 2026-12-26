import type { Payment } from '@zkpay/sdk';
import type { MintedId } from '@zkpay/sdk/mint';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  SILENT_READER,
  createEip155FixtureReader,
  createSolanaFixtureReader,
  createSuiFixtureReader,
  publishedSolanaElf,
  publishedSuiModule,
  slowNetwork,
  suiGraphqlData,
  withLastByteChanged,
} from '../test/chain-fixtures.ts';
import { paymentAnswer } from '../test/payment-answer.ts';
import { BASE, SOLANA, SUI, mint, termsOf } from '../test/payments.ts';
import { REPLACED_PAYMENTS, SOLANA_DEVNET_PAYMENT, SUI_TESTNET_PAYMENT } from '../test/testnet-payments.ts';
import { judgeAddress, opinionOfZkpay, type AddressCheck, type ZkpayRecord } from './address-check.ts';
import { createAddressEvidence } from './address-evidence.ts';
import { openSources, type SourceOptions } from './network-sources.ts';

const SOMEBODY_ELSE = '0x000000000000000000000000000000000000dEaD';
const [FIRST, SECOND, THIRD] = ['first', 'second', 'third'].map((name) => `https://${name}.example.test/v1?key=secret`) as [
  string,
  string,
  string,
];

const pass = (ms: number): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);
const answering = (network: string, readers: Readonly<Record<string, unknown>>): SourceOptions => ({
  rpcOverrideUrls: { [network]: Object.keys(readers) },
  openReader: (_family, url) => readers[url],
});

let leave: () => void;
let check: (zkpay?: ZkpayRecord) => AddressCheck;

async function open(id: string, options: SourceOptions): Promise<void> {
  const terms = termsOf(id);
  const sources = openSources({ caip2: terms.display.caip2, family: terms.family }, options);
  const evidence = createAddressEvidence(terms, sources);
  leave = evidence.subscribe(() => undefined);
  check = (zkpay) => {
    const gathered = evidence.getSnapshot();
    return judgeAddress({ terms, sources, evidence: gathered, opinion: opinionOfZkpay(terms, gathered, zkpay) });
  };
  await pass(0);
}

let onBase: MintedId;
let onSolana: MintedId;
let onSui: MintedId;
beforeAll(async () => {
  [onBase, onSolana, onSui] = await Promise.all([mint(), mint({ network: SOLANA }), mint({ network: SUI })]);
});

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  leave();
  expect(vi.getTimerCount()).toBe(0);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const onNetwork = (deposit: string) => createEip155FixtureReader({ deposit });

describe('the payment address on an EVM network, whose contract can be asked for it', () => {
  const recordOf = (changes: Partial<Payment> = {}): Payment => paymentAnswer(onBase, changes);

  it('is ready once the contract names the same one', async () => {
    await open(onBase.id, { openReader: () => onNetwork(onBase.deposit.address) });

    expect(check()).toMatchObject({
      kind: 'ready',
      payment: { id: onBase.id, deposit: { address: onBase.deposit.address }, crossCheck: { kind: 'checked' }, isNetworkSilent: false },
    });
  });

  it('is ready once zkpay names the same one, however long the network takes', async () => {
    const { reader, answer } = slowNetwork(onNetwork(onBase.deposit.address));
    await open(onBase.id, { openReader: () => reader });
    expect(check('pending')).toEqual({ kind: 'checking' });
    expect(check(recordOf())).toMatchObject({ kind: 'ready', payment: { crossCheck: { kind: 'checked' }, isNetworkSilent: false } });

    await pass(4_000);
    expect(check(recordOf())).toMatchObject({ kind: 'ready', payment: { crossCheck: { kind: 'checked' }, isNetworkSilent: true } });

    answer();
    await pass(0);
    expect(check(recordOf())).toMatchObject({ kind: 'ready', payment: { isNetworkSilent: false } });
  });

  it.each([
    ['another address', { deposit_address: SOMEBODY_ELSE }],
    ['something that is no address', { deposit_address: 'not-a-valid-address' }],
    ['another payment', { digest: 'ff'.repeat(32) }],
  ])('is withheld when zkpay answers with %s, also after the contract has confirmed it', async (_case, changes) => {
    await open(onBase.id, { openReader: () => onNetwork(onBase.deposit.address) });
    expect(check('pending').kind).toBe('ready');

    expect(check(recordOf(changes))).toMatchObject({ kind: 'stopped', stop: { kind: 'mismatch', source: 'zkpay', hosts: [] } });
  });

  it('is withheld when a source names another one, and that source is named without its key', async () => {
    const readers = {
      [FIRST]: onNetwork(onBase.deposit.address),
      [SECOND]: onNetwork(SOMEBODY_ELSE),
      [THIRD]: onNetwork(onBase.deposit.address),
    };
    await open(onBase.id, answering(BASE, readers));

    expect(check(recordOf())).toMatchObject({
      kind: 'stopped',
      stop: { kind: 'mismatch', source: 'network', hosts: ['second.example.test'] },
    });
  });

  it.each([
    ['first', FIRST],
    ['second', SECOND],
    ['third', THIRD],
  ])('is confirmed by the %s source when the others give no answer', async (_which, only) => {
    const silent = { [FIRST]: SILENT_READER, [SECOND]: SILENT_READER, [THIRD]: SILENT_READER };
    await open(onBase.id, answering(BASE, { ...silent, [only]: onNetwork(onBase.deposit.address) }));

    expect(check()).toMatchObject({ kind: 'ready', payment: { crossCheck: { kind: 'checked' } } });
  });

  it('is confirmed by the next source when one hangs', async () => {
    const { reader } = slowNetwork(onNetwork(onBase.deposit.address));
    await open(onBase.id, answering(BASE, { [FIRST]: onNetwork(onBase.deposit.address), [SECOND]: reader }));
    expect(check()).toEqual({ kind: 'checking' });

    await pass(1_500);

    expect(check().kind).toBe('ready');
  });

  it.each([
    ['the network has no zkpay contract yet', createEip155FixtureReader(), 'not_deployed', false],
    ['the network gives no answer', SILENT_READER, 'unreachable', true],
  ])('is unchecked when %s and zkpay does not know it', async (_case, reader, reason, isNetworkSilent) => {
    await open(onBase.id, { openReader: () => reader });

    expect(check('pending')).toEqual({ kind: 'checking' });
    expect(check()).toMatchObject({ kind: 'ready', payment: { crossCheck: { kind: 'unchecked', reason }, isNetworkSilent } });
  });

  it('is unchecked after four seconds without an answer, and confirmed when one comes later', async () => {
    const { reader, answer } = slowNetwork(onNetwork(onBase.deposit.address));
    await open(onBase.id, { openReader: () => reader });
    await pass(3_999);
    expect(check()).toEqual({ kind: 'checking' });

    await pass(1);
    expect(check()).toMatchObject({ kind: 'ready', payment: { crossCheck: { kind: 'unchecked', reason: 'unreachable' } } });

    answer();
    await pass(0);
    expect(check()).toMatchObject({ kind: 'ready', payment: { crossCheck: { kind: 'checked' } } });
  });
});

describe('the payment address on Solana and Sui, where only this page computes it', () => {
  it.each([SOLANA_DEVNET_PAYMENT, SUI_TESTNET_PAYMENT])('is the one that the contract uses on $network', async ({ id, deposit, reader }) => {
    await open(id, { openReader: () => reader });

    expect(check()).toMatchObject({
      kind: 'ready',
      payment: { deposit: { address: deposit }, crossCheck: { kind: 'computed_here' }, isNetworkSilent: false },
    });
  });

  it.each(REPLACED_PAYMENTS)('is not computed for the contract that zkpay replaced on $network', async ({ id, reader }) => {
    await open(id, { openReader: () => reader });

    expect(check()).toMatchObject({ kind: 'stopped', stop: { kind: 'anchor_failed', reason: 'code-mismatch' } });
  });

  it.each([
    ['a Solana program', () => onSolana, createSolanaFixtureReader({ upgradeable: true }), 'upgradeable'],
    ['a Sui package', () => onSui, createSuiFixtureReader({ immutable: false }), 'not-immutable'],
  ])('is not computed for %s that somebody can still change', async (_contract, payment, reader, reason) => {
    await open(payment().id, { openReader: () => reader });

    expect(check()).toMatchObject({ kind: 'stopped', stop: { kind: 'anchor_failed', reason } });
  });

  it('is confirmed when zkpay names the same one', async () => {
    await open(onSolana.id, { openReader: () => createSolanaFixtureReader() });

    expect(check(paymentAnswer(onSolana))).toMatchObject({ kind: 'ready', payment: { crossCheck: { kind: 'checked' } } });
  });

  it('does not wait for zkpay when a second source sees the same contract', async () => {
    const [seen, alsoSeen] = [createSolanaFixtureReader(), createSolanaFixtureReader()];
    await open(onSolana.id, answering(SOLANA, { [FIRST]: seen, [SECOND]: alsoSeen }));
    expect(check('pending')).toMatchObject({ kind: 'ready', payment: { crossCheck: { kind: 'computed_here' } } });
    leave();

    await open(onSolana.id, answering(SOLANA, { [FIRST]: seen }));
    expect(check('pending')).toEqual({ kind: 'checking' });
  });

  it.each([
    [
      'another program',
      SOLANA,
      () => onSolana,
      createSolanaFixtureReader(),
      createSolanaFixtureReader({ elf: withLastByteChanged(publishedSolanaElf()) }),
    ],
    [
      'another package',
      SUI,
      () => onSui,
      createSuiFixtureReader(),
      createSuiFixtureReader({ module: withLastByteChanged(publishedSuiModule()) }),
    ],
  ])('is withheld when a second source sees %s, and both are named', async (_case, network, payment, first, second) => {
    await open(payment().id, answering(network, { [FIRST]: first, [SECOND]: second }));

    expect(check()).toMatchObject({
      kind: 'stopped',
      stop: { kind: 'mismatch', source: 'network', hosts: ['first.example.test', 'second.example.test'] },
    });
  });

  it('is unknown while no source tells whether the contract is the real one, and ready when one does later', async () => {
    const { reader, answer } = slowNetwork(createSolanaFixtureReader());
    await open(onSolana.id, { openReader: () => reader });
    expect(check()).toEqual({ kind: 'checking' });

    await pass(4_000);
    expect(check()).toEqual({ kind: 'unreachable' });

    answer();
    await pass(0);
    expect(check().kind).toBe('ready');
  });
});

describe('a Sui payment read over GraphQL', () => {
  const answerWith = (options: Parameters<typeof suiGraphqlData>[1]): void => {
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) =>
      Promise.resolve(Response.json({ data: suiGraphqlData(init.body as string, options) })),
    );
  };

  it('trusts the package that the publish transaction froze', async () => {
    answerWith({});
    await open(onSui.id, {});
    await vi.waitFor(() => {
      expect(check().kind).toBe('ready');
    });
  });

  it('needs another source when this one has dropped the publish transaction', async () => {
    answerWith({ publishTransactionPruned: true });
    await open(onSui.id, {});
    await vi.waitFor(() => {
      expect(check()).toEqual({ kind: 'unreachable' });
    });
  });
});
