// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setTabHidden } from '../../test/live-api.ts';
import { transferBody, viewOf, type PaymentBody } from '../../test/payment-body.ts';
import { createWritableStore } from '../store.ts';
import type { NodeAnswer, TxFacts } from '../tx-readers.ts';
import type { LivePayment } from './live-payment.ts';
import { createOwnTransfer, type OwnTransferLog } from './own-transfer.ts';
import { NotSentError } from './wallet-error.ts';

const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const AMOUNT = 25_000_000n;
const HASH = `0x${'aB'.repeat(32)}`;
const SUCCEEDED: TxFacts = { outcome: 'succeeded', isConfirmed: false, credits: [] };
const FAILED: TxFacts = { outcome: 'failed', isConfirmed: true };
const WAITING_FOR_A_BLOCK: TxFacts = { outcome: 'unknown', isConfirmed: false };

describe('Transfer that the payer sent from this page', () => {
  const read = vi.fn<(hash: string) => Promise<NodeAnswer<TxFacts>>>();
  const payment = createWritableStore<LivePayment>({ record: 'off', view: null, isUnreachable: false });
  let own: OwnTransferLog;
  let leave: () => void;

  const openPage = (): void => {
    own = createOwnTransfer({ storageKey: 'transfer', asked: AMOUNT, payment, read });
    leave = own.subscribe(() => undefined);
  };
  const reload = (): void => {
    leave();
    openPage();
  };
  const pass = (ms: number): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);
  const phase = (): string => own.getSnapshot().phase;
  const showPayment = (fields: PaymentBody): void => {
    payment.set({ record: 'found', view: viewOf(fields), isUnreachable: false });
  };

  beforeEach(() => {
    vi.useFakeTimers();
    sessionStorage.clear();
    payment.set({ record: 'off', view: null, isUnreachable: false });
    read.mockReset();
    read.mockResolvedValue(null);
    openPage();
  });

  afterEach(() => {
    leave();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('keeps the hash through a reload', async () => {
    await own.send(AMOUNT, () => Promise.resolve(HASH));

    reload();

    expect(own.getSnapshot()).toEqual({ phase: 'sent', hash: HASH, amount: AMOUNT });
  });

  it('asks the wallet once when the payer clicks twice', async () => {
    const askWallet = vi.fn(() => Promise.resolve(HASH));

    await Promise.all([own.send(AMOUNT, askWallet), own.send(AMOUNT, askWallet)]);

    expect(askWallet).toHaveBeenCalledTimes(1);
  });

  it('asks no wallet again while the first transfer is on its way', async () => {
    await own.send(AMOUNT, () => Promise.resolve(HASH));
    const askWallet = vi.fn(() => Promise.resolve(HASH));

    await own.send(AMOUNT, askWallet);

    expect(askWallet).not.toHaveBeenCalled();
  });

  it('asks no wallet for more than is still due', async () => {
    showPayment({ received: { confirmed: '0', pending: '24100000' } });
    const askWallet = vi.fn(() => Promise.resolve(HASH));

    await expect(own.send(AMOUNT, askWallet)).rejects.toThrow(NotSentError);

    expect(askWallet).not.toHaveBeenCalled();
    expect(phase()).toBe('none');
  });

  it('does not know what happened when the page was reloaded with the wallet still open', () => {
    void own.send(AMOUNT, () => new Promise(() => undefined));
    expect(phase()).toBe('asking');

    reload();

    expect(own.getSnapshot()).toMatchObject({ phase: 'lost', hash: null, amount: AMOUNT });
  });

  it('gives up on a wallet that has not answered after two minutes', async () => {
    void own.send(AMOUNT, () => new Promise(() => undefined));

    await pass(2 * MINUTE - 1);
    expect(phase()).toBe('asking');
    await pass(1);

    expect(own.getSnapshot()).toMatchObject({ phase: 'lost', hash: null });
  });

  it('takes the hash of a wallet that answers after all', async () => {
    let answer: (hash: string) => void = () => undefined;
    void own.send(AMOUNT, () => new Promise((resolve) => (answer = resolve)));
    await pass(3 * MINUTE);

    answer(HASH);
    await pass(0);

    expect(own.getSnapshot()).toEqual({ phase: 'sent', hash: HASH, amount: AMOUNT });
  });

  it('keeps the second transfer when the first wallet refuses after the payer moved on', async () => {
    let refuse: (reason: Error) => void = () => undefined;
    void own.send(AMOUNT, () => new Promise((_resolve, reject) => (refuse = reject)));
    own.forget();
    await own.send(AMOUNT, () => Promise.resolve(HASH));

    refuse(new NotSentError());
    await pass(0);

    expect(own.getSnapshot()).toEqual({ phase: 'sent', hash: HASH, amount: AMOUNT });
  });

  it('is free again when the wallet sent nothing', async () => {
    const refusal = new NotSentError('Rejected');

    await expect(own.send(AMOUNT, () => Promise.reject(refusal))).rejects.toBe(refusal);

    expect(phase()).toBe('none');
    reload();
    expect(phase()).toBe('none');
  });

  it('stays blocked when nobody can tell whether the wallet sent anything', async () => {
    await own.send(AMOUNT, () => Promise.reject(new Error('Internal error')));

    expect(own.getSnapshot()).toEqual({
      phase: 'lost',
      hash: null,
      amount: AMOUNT,
      walletMessage: 'Internal error',
    });
  });

  it('stays blocked when the wallet answers without a hash', async () => {
    await own.send(AMOUNT, () => Promise.resolve(undefined));

    expect(own.getSnapshot()).toMatchObject({ phase: 'lost', hash: null });
  });

  it('follows a transfer whose broadcast got no answer', async () => {
    read.mockResolvedValue(SUCCEEDED);

    await own.send(AMOUNT, (identify) => {
      identify(HASH);
      return Promise.reject(new Error('Failed to fetch'));
    });
    await pass(4 * SECOND);

    expect(own.getSnapshot()).toEqual({ phase: 'arrived', hash: HASH, amount: AMOUNT });
  });

  it('is free again when the payer decides to pay again', async () => {
    await own.send(AMOUNT, () => Promise.reject(new Error('Internal error')));

    own.forget();

    expect(phase()).toBe('none');
    reload();
    expect(phase()).toBe('none');
  });

  it('says when the transfer arrived, and stays blocked', async () => {
    await own.send(AMOUNT, () => Promise.resolve(HASH));
    read.mockResolvedValue(SUCCEEDED);
    await pass(4 * SECOND);

    expect(phase()).toBe('arrived');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('says when the transfer failed, and is free again', async () => {
    await own.send(AMOUNT, () => Promise.resolve(HASH));
    read.mockResolvedValue(FAILED);
    await pass(4 * SECOND);
    expect(own.getSnapshot()).toEqual({ phase: 'failed', hash: HASH, amount: AMOUNT });

    const askWallet = vi.fn(() => Promise.resolve(HASH));
    await own.send(AMOUNT, askWallet);

    expect(askWallet).toHaveBeenCalledTimes(1);
  });

  it('gives a transfer up as lost after two minutes without a sign of it', async () => {
    await own.send(AMOUNT, () => Promise.resolve(HASH));

    await pass(115 * SECOND);
    expect(phase()).toBe('sent');
    await pass(15 * SECOND);

    expect(phase()).toBe('lost');
  });

  it('keeps waiting for a transfer that waits for a block', async () => {
    await own.send(AMOUNT, () => Promise.resolve(HASH));
    read.mockResolvedValue(WAITING_FOR_A_BLOCK);

    await pass(20 * MINUTE);

    expect(phase()).toBe('sent');
  });

  it('finds a lost transfer that arrives after all', async () => {
    await own.send(AMOUNT, () => Promise.resolve(HASH));
    await pass(5 * MINUTE);
    read.mockResolvedValue(SUCCEEDED);

    await pass(MINUTE);

    expect(phase()).toBe('arrived');
  });

  it('is accounted for once the payment lists the transfer', async () => {
    await own.send(AMOUNT, () => Promise.resolve(HASH));

    showPayment({ transfers: [transferBody({ tx_hash: HASH.toLowerCase(), status: 'detected' })] });

    expect(phase()).toBe('none');
  });

  it('is accounted for once the payment needs nothing more', async () => {
    await own.send(AMOUNT, () => Promise.resolve(HASH));

    showPayment({ status: 'paid', amount_status: 'paid' });

    expect(phase()).toBe('none');
  });

  it('is not accounted for by a transfer that the network dropped', async () => {
    await own.send(AMOUNT, () => Promise.resolve(HASH));

    showPayment({ transfers: [transferBody({ tx_hash: HASH, status: 'dropped' })] });

    expect(phase()).toBe('sent');
  });

  it('asks the network nothing while the tab is hidden, and at once when the payer comes back', async () => {
    await own.send(AMOUNT, () => Promise.resolve(HASH));
    setTabHidden(true);
    read.mockClear();
    await pass(MINUTE);
    expect(read).not.toHaveBeenCalled();
    read.mockResolvedValue(SUCCEEDED);

    setTabHidden(false);
    await pass(0);

    expect(phase()).toBe('arrived');
  });

  it.each([
    ['after a transfer', Promise.resolve(HASH)],
    ['with the wallet still open', new Promise(() => undefined)],
  ])('leaves no timer behind %s', async (_case, walletAnswer) => {
    void own.send(AMOUNT, () => walletAnswer);
    await pass(0);

    leave();

    expect(vi.getTimerCount()).toBe(0);
  });
});
