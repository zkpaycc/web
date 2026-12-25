// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createUiStrings } from '@zkpay/i18n';
import { UiProvider } from '@zkpay/ui';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ProblemSolverDialog } from './ProblemSolverDialog.tsx';

const FIRST_HASH = `0x${'aa'.repeat(32)}`;
const SECOND_HASH = `0x${'bb'.repeat(32)}`;
const SOMEBODY_ELSE = '0x1234567890123456789012345678901234567890';

const fetchFn = vi.fn<typeof fetch>();
const onOpenRpcPicker = vi.fn();

function check(hash: string): void {
  fireEvent.change(screen.getByRole('textbox', { name: 'Transaction hash (TxID)' }), { target: { value: hash } });
  fireEvent.click(screen.getByRole('button', { name: 'Check transaction' }));
}

beforeEach(() => {
  fetchFn.mockReset().mockImplementation(() => Promise.resolve(Response.json({ result: null })));
  onOpenRpcPicker.mockReset();
  render(
    <UiProvider strings={createUiStrings('en')}>
      <ProblemSolverDialog
        open
        onClose={vi.fn()}
        expected={{
          id: 'zkpay1test',
          family: 'eip155',
          caip2: 'eip155:8453',
          networkName: 'Base',
          testnet: false,
          depositAddress: '0x9f3a6c1e5b7d2048aa61c3f09e4d7b12aa61c3f0',
          destinationAddress: '0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc',
          expectedSymbol: 'ETH',
        }}
        paymentRef="7W301-Z651K"
        explorerRecordHref="/x/zkpay1test"
        apiBaseUrl={null}
        fetchFn={fetchFn}
        onOpenRpcPicker={onOpenRpcPicker}
      />
    </UiProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'I sent it, but nothing shows' }));
});
afterEach(cleanup);

it('shows the answer for the hash in the field, not a late one for the hash before it', async () => {
  const firstAnswer = Promise.withResolvers<undefined>();
  const transferToSomebodyElse = { to: SOMEBODY_ELSE, value: '0x1', status: '0x1', blockNumber: '0x1', logs: [] };
  fetchFn.mockImplementation(async (_url, init) => {
    if (!(init?.body as string).includes(FIRST_HASH)) return Response.json({ result: null });
    await firstAnswer.promise;
    return Response.json({ result: transferToSomebodyElse });
  });

  check(FIRST_HASH);
  check(SECOND_HASH);
  await screen.findByText('Transaction not found yet');
  firstAnswer.resolve(undefined);
  await new Promise((resolve) => setTimeout(resolve, 50));

  expect(screen.queryByText('Sent to a different address')).toBeNull();
  expect(screen.getByText('Transaction not found yet')).toBeDefined();
});

it('offers another network source when a network does not answer', async () => {
  fetchFn.mockImplementation(() => Promise.resolve(new Response(null, { status: 429 })));

  check(FIRST_HASH);
  fireEvent.click(await screen.findByRole('button', { name: 'Change network source' }));

  expect(onOpenRpcPicker).toHaveBeenCalledOnce();
});
