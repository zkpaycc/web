// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MintedId } from '@zkpay/sdk/mint';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { pressOnceThere } from '../../test/page.ts';
import { BASE, evmNetworkOf, mint } from '../../test/payments.ts';
import { openCheckout } from '../../test/render.tsx';

const API = 'https://api.example.test';
const FIRST_HASH = `0x${'aa'.repeat(32)}`;
const SECOND_HASH = `0x${'bb'.repeat(32)}`;

const fetchFn = vi.fn<typeof fetch>();
const knowsNothing = (): Promise<Response> => Promise.resolve(Response.json({ result: null }));
const refuses = (): Promise<Response> => Promise.resolve(new Response(null, { status: 429 }));

const dialog = () => within(screen.getByRole('dialog'));

function press(name: string): void {
  fireEvent.click(dialog().getByRole('button', { name }));
}

const openSolver = (): Promise<void> => pressOnceThere('Problem with your payment?');

function check(hash: string): void {
  fireEvent.change(dialog().getByRole('textbox', { name: 'Transaction hash (TxID)' }), { target: { value: hash } });
  press('Check transaction');
}

let payment: MintedId;
beforeAll(async () => {
  payment = await mint();
});

beforeEach(async () => {
  fetchFn.mockReset().mockImplementation(knowsNothing);
  openCheckout(payment, evmNetworkOf(payment), { apiBaseUrl: API, options: { fetchFn } });
  await openSolver();
});

afterEach(() => {
  Reflect.deleteProperty(navigator, 'clipboard');
});

it('answers without a wallet and leads to the record of the payment', () => {
  expect(dialog().getByRole('heading', { name: 'Problem with your payment?' })).toBeDefined();
  expect(dialog().queryByRole('button', { name: /connect/i })).toBeNull();
  expect(dialog().getByRole('link', { name: 'Read-only record' }).getAttribute('href')).toBe(`/x/${payment.id}`);
});

it.each([
  ['My wallet shows a warning', /^Your wallet may warn that you've never sent to this address\./],
  ["It's stuck at the payment address", /^You don't need to do anything\./],
  ['Wrong amount, wrong coin, or I want a refund', /^zkpay never holds funds\./],
])('has an answer to "%s", and a way back to the questions, both of which the focus follows', (question, answer) => {
  press(question);

  expect(document.activeElement).toBe(dialog().getByRole('heading', { name: question }));
  expect(dialog().getByText(answer)).toBeDefined();

  press('Back to the list');

  expect(document.activeElement).toBe(dialog().getByRole('heading', { name: 'Problem with your payment?' }));
  expect(dialog().getByRole('button', { name: question })).toBeDefined();
});

it('calls a warning about a first transfer expected only where each payment has its own address', async () => {
  cleanup();
  const channel = await mint({ amount: null });
  openCheckout(channel, evmNetworkOf(channel), { apiBaseUrl: API, options: { fetchFn } });
  await openSolver();
  press('My wallet shows a warning');

  expect(dialog().getByText(/looks similar to one you used before, stop\./)).toBeDefined();
  expect(dialog().queryByText(/never sent to this address/)).toBeNull();
});

it('starts with the questions again when it is opened a second time', async () => {
  press("It's stuck at the payment address");
  press('Close');

  await openSolver();

  expect(dialog().getByRole('button', { name: "It's stuck at the payment address" })).toBeDefined();
});

describe('the check of a transaction', () => {
  beforeEach(() => {
    press('I sent it, but nothing shows');
  });

  it('shows the answer for the hash in the field, not a late one for the hash before it', async () => {
    const firstAnswer = Promise.withResolvers<undefined>();
    const failedTransaction = { to: null, value: '0x0', status: '0x0', blockNumber: '0x1', logs: [] };
    fetchFn.mockImplementation(async (_url, init) => {
      if (!((init?.body ?? '') as string).includes(FIRST_HASH)) return Response.json({ result: null });
      await firstAnswer.promise;
      return Response.json({ result: failedTransaction });
    });

    check(FIRST_HASH);
    check(SECOND_HASH);
    await dialog().findByText('Transaction not found');
    firstAnswer.resolve(undefined);
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(dialog().queryByText('Failed on Base')).toBeNull();
    expect(dialog().getByText('Transaction not found')).toBeDefined();
  });

  it('reads the answer out from within the dialog, the only part that a screen reader hears', async () => {
    check(FIRST_HASH);

    await waitFor(() => {
      expect(dialog().getByRole('status').textContent).toMatch(
        /^Transaction not found\. We can't find this transaction on Base, /,
      );
    });
  });

  it('starts as soon as a hash is pasted', async () => {
    const readText = () => Promise.resolve(FIRST_HASH);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { readText } });

    press('Paste');

    expect(await dialog().findByText('Transaction not found')).toBeDefined();
  });

  it('knows the token and the address of this payment', async () => {
    const word = (value: string): string => `0x${value.padStart(64, '0')}`;
    const transfer = {
      address: '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',
      topics: [
        '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef',
        word('1'),
        word(payment.deposit.address.slice(2).toLowerCase()),
      ],
      data: word('17d7840'),
    };
    fetchFn.mockImplementation((_url, init) => {
      const { method } = JSON.parse((init?.body ?? '{}') as string) as { readonly method?: string };
      const answers: Readonly<Record<string, unknown>> = {
        eth_getTransactionByHash: { to: transfer.address, value: '0x0', blockNumber: '0x64' },
        eth_getTransactionReceipt: { status: '0x1', logs: [transfer] },
        eth_blockNumber: '0xc8',
        eth_getBlockByNumber: { number: '0x64' },
      };
      return Promise.resolve(Response.json({ result: answers[method ?? ''] ?? null }));
    });

    check(FIRST_HASH);

    expect(await dialog().findByText('Confirmed on Base')).toBeDefined();
    expect(dialog().getByText(/^Your USDC reached the payment address on Base\./)).toBeDefined();
  });

  it('names this payment when zkpay knows several in the transaction', async () => {
    const data = ['AAAAA-AAAAA', payment.ref].map((ref) => ({ payment: { ref, status: 'paid' } }));
    fetchFn.mockImplementation((url) =>
      Promise.resolve(Response.json((url as string).startsWith(API) ? { data } : { result: null })),
    );

    check(FIRST_HASH);

    const answer = within(await dialog().findByTestId('tx-lookup-result'));
    expect(answer.getByText(payment.ref)).toBeDefined();
  });

  it('asks the source that the payer has chosen for the network', async () => {
    const chosen = 'https://chosen.example.test';
    cleanup();
    openCheckout(payment, evmNetworkOf(payment), {
      options: { fetchFn, rpcOverrideUrls: { [BASE]: [chosen] } },
    });
    await openSolver();
    press('I sent it, but nothing shows');

    check(FIRST_HASH);

    await dialog().findByText('Transaction not found');
    expect(fetchFn.mock.calls.map(([url]) => url)).toContain(chosen);
  });

  it('offers another source when the network of the payment gives no answer', async () => {
    fetchFn.mockImplementation(refuses);

    check(FIRST_HASH);
    fireEvent.click(await dialog().findByRole('button', { name: 'Change network source' }));

    expect(await screen.findByRole('dialog', { name: 'Change network source' })).toBeDefined();
  });

  it.each([
    ['the transaction hash', FIRST_HASH, 'Transaction not found', `\nTransaction: ${FIRST_HASH}`],
    ['nothing of a pasted text that is no hash and can be private', 'twelve secret words', 'Not a recognised transaction hash', ''],
  ])('gives the seller %s', async (_what, pasted, headline, end) => {
    check(pasted);
    await dialog().findByText(headline);

    press('Copy for the seller');

    const text = await dialog().findByRole<HTMLTextAreaElement>('textbox', { name: 'Copy for the seller' });
    expect(text.value).toBe(`Payment ref: ${payment.ref}${end}`);
  });

  it('has forgotten the answer when the dialog opens again', async () => {
    check(FIRST_HASH);
    await dialog().findByText('Transaction not found');

    press('Close');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    await openSolver();
    press('I sent it, but nothing shows');

    expect(dialog().getByRole<HTMLInputElement>('textbox', { name: 'Transaction hash (TxID)' }).value).toBe('');
    expect(dialog().queryByText('Transaction not found')).toBeNull();
  });
});
