// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { mintId, type MintedId } from '@zkpay/sdk/mint';
import { afterEach, describe, expect, it } from 'vitest';
import {
  SOL_DEST,
  buildActiveSnapshot,
  createEip155FixtureReader,
  createSolanaFixtureReader,
} from '../../test/chain-fixtures.ts';
import { PayApp } from '../App.tsx';

const SNAPSHOT = buildActiveSnapshot();
const SOLANA = 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp';
const SOLANA_USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const BASE_USDC = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913';
const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';

type Results = Readonly<Record<string, unknown>>;

function nodeWith(results: Results): typeof fetch {
  return (_url, init) => {
    const { method = '' } = JSON.parse((init?.body ?? '{}') as string) as { method?: string };
    return Promise.resolve(Response.json({ result: results[method] ?? null }));
  };
}

async function lookUpInCheckout({ id }: MintedId, readerOverride: unknown, hash: string, results: Results): Promise<void> {
  render(
    <PayApp
      initialPathname={`/p/${id}`}
      apiBaseUrl={null}
      pipelineOptions={{
        apiBaseUrl: null,
        fetchFn: nodeWith(results),
        readerOverride,
        crossCheckReaderOverride: readerOverride,
      }}
    />,
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Problem?' }));
  fireEvent.click(screen.getByRole('button', { name: 'I sent it, but nothing shows' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Transaction hash (TxID)' }), { target: { value: hash } });
  fireEvent.click(screen.getByRole('button', { name: 'Check transaction' }));
}

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('the transaction lookup of the checkout', () => {
  it('knows which token the payment asks for', async () => {
    const payment = await mintId(
      { network: 'eip155:8453', asset: 'USDC', amount: 10_000_000n },
      { destination: '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC', snapshot: SNAPSHOT },
    );
    const word = (value: string): string => `0x${value.padStart(64, '0')}`;
    const topics = [TRANSFER_TOPIC, word('1'), word(payment.deposit.address.slice(2))];

    await lookUpInCheckout(payment, createEip155FixtureReader(), `0x${'ab'.repeat(32)}`, {
      eth_getTransactionByHash: { to: BASE_USDC, value: '0x0', blockNumber: '0x1' },
      eth_getTransactionReceipt: { status: '0x1', logs: [{ address: BASE_USDC, topics, data: word('989680') }] },
      eth_getBlockByNumber: { number: '0x2' },
    });

    expect(await screen.findByText('Confirmed on Base')).toBeDefined();
  });

  it('knows which token account zkpay counts on Solana', async () => {
    const payment = await mintId(
      { network: SOLANA, asset: 'USDC', amount: 10_000_000n },
      { destination: SOL_DEST, snapshot: SNAPSHOT },
    );
    const received = { accountIndex: 0, mint: SOLANA_USDC, owner: payment.deposit.address, uiTokenAmount: { amount: '5' } };

    await lookUpInCheckout(payment, createSolanaFixtureReader(), '5'.repeat(88), {
      getTransaction: {
        meta: { err: null, preBalances: [], postBalances: [], preTokenBalances: [], postTokenBalances: [received] },
        transaction: { message: { accountKeys: [{ pubkey: 'AnotherTokenAccount' }] } },
      },
    });

    expect(await screen.findByText('Sent to another token account')).toBeDefined();
  });
});
