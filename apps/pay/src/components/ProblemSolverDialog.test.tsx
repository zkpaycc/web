// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createUiStrings } from '@zkpay/i18n';
import { UiProvider } from '@zkpay/ui';
import { useState, type ReactElement } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ProblemSolverDialog } from './ProblemSolverDialog.tsx';

const FIRST_HASH = `0x${'aa'.repeat(32)}`;
const SECOND_HASH = `0x${'bb'.repeat(32)}`;
const PAYMENT_REF = '7W301-Z651K';
const API = 'https://api.example.test';

const fetchFn = vi.fn<typeof fetch>();
const onOpenRpcPicker = vi.fn();

function CheckoutWithProblem(): ReactElement {
  const [isOpen, setIsOpen] = useState(true);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setIsOpen(true);
        }}
      >
        Problem?
      </button>
      <ProblemSolverDialog
        open={isOpen}
        onClose={() => {
          setIsOpen(false);
        }}
        expected={{
          family: 'eip155',
          caip2: 'eip155:8453',
          networkName: 'Base',
          testnet: false,
          depositAddress: '0x9f3a6c1e5b7d2048aa61c3f09e4d7b12aa61c3f0',
          expectedSymbol: 'ETH',
        }}
        paymentRef={PAYMENT_REF}
        explorerRecordHref="/x/zkpay1test"
        apiBaseUrl={API}
        fetchFn={fetchFn}
        onOpenRpcPicker={onOpenRpcPicker}
      />
    </>
  );
}

function openTxCheck(): void {
  fireEvent.click(screen.getByRole('button', { name: 'I sent it, but nothing shows' }));
}

function check(hash: string): void {
  fireEvent.change(screen.getByRole('textbox', { name: 'Transaction hash (TxID)' }), { target: { value: hash } });
  fireEvent.click(screen.getByRole('button', { name: 'Check transaction' }));
}

beforeEach(() => {
  fetchFn.mockReset().mockImplementation(() => Promise.resolve(Response.json({ result: null })));
  onOpenRpcPicker.mockReset();
  render(
    <UiProvider strings={createUiStrings('en')}>
      <CheckoutWithProblem />
    </UiProvider>,
  );
  openTxCheck();
});
afterEach(() => {
  cleanup();
  Reflect.deleteProperty(navigator, 'clipboard');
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
  await screen.findByText('Transaction not found');
  firstAnswer.resolve(undefined);
  await new Promise((resolve) => setTimeout(resolve, 50));

  expect(screen.queryByText('Failed on Base')).toBeNull();
  expect(screen.getByText('Transaction not found')).toBeDefined();
});

it('reads the answer out from within the dialog, the only part that a screen reader hears', async () => {
  const liveRegion = within(screen.getByRole('dialog')).getByRole('status');

  check(FIRST_HASH);

  await waitFor(() => {
    expect(liveRegion.textContent).toMatch(/^Transaction not found\. We can't find this transaction on Base, /);
  });
});

it('checks a hash as soon as it is pasted', async () => {
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { readText: () => Promise.resolve(FIRST_HASH) } });

  fireEvent.click(screen.getByRole('button', { name: 'Paste' }));

  expect(await screen.findByText('Transaction not found')).toBeDefined();
});

it('offers another network source when the network of the payment does not answer', async () => {
  fetchFn.mockImplementation(() => Promise.resolve(new Response(null, { status: 429 })));

  check(FIRST_HASH);
  fireEvent.click(await screen.findByRole('button', { name: 'Change network source' }));

  expect(onOpenRpcPicker).toHaveBeenCalledOnce();
});

it('names this payment when zkpay knows several in the transaction', async () => {
  const data = ['AAAAA-AAAAA', PAYMENT_REF].map((ref) => ({ payment: { ref, status: 'paid' } }));
  fetchFn.mockImplementation((url) =>
    Promise.resolve(Response.json((url as string).startsWith(API) ? { data } : { result: null })),
  );

  check(FIRST_HASH);

  expect(await screen.findByText(`zkpay payment ref ${PAYMENT_REF}, status paid`)).toBeDefined();
});

it.each([
  ['the transaction hash', FIRST_HASH, 'Transaction not found', `Payment ref: ${PAYMENT_REF}\nTransaction: ${FIRST_HASH}`],
  ['nothing about a pasted text that is no hash and can be private', 'twelve secret words', 'Not a recognised transaction hash', `Payment ref: ${PAYMENT_REF}`],
])('tells the seller %s', async (_what, pasted, headline, text) => {
  check(pasted);
  await screen.findByText(headline);

  fireEvent.click(screen.getByRole('button', { name: 'Copy ref & details for seller' }));

  expect((await screen.findByRole<HTMLTextAreaElement>('textbox', { name: 'Copy ref & details for seller' })).value).toBe(text);
});

it.each([
  ['Close', openTxCheck],
  ['Change network source', () => undefined],
])('has forgotten the answer when it opens again after "%s"', async (leave, goBackToTheCheck) => {
  fetchFn.mockImplementation(() => Promise.resolve(new Response(null, { status: 429 })));
  check(FIRST_HASH);
  await screen.findByText("Can't reach Base right now");

  fireEvent.click(screen.getByRole('button', { name: leave }));
  fireEvent.click(screen.getByRole('button', { name: 'Problem?' }));
  goBackToTheCheck();

  expect(screen.getByRole('button', { name: 'Check transaction' })).toBeDefined();
  expect(screen.queryByText("Can't reach Base right now")).toBeNull();
});
