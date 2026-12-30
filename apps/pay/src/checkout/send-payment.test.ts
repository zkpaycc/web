// @vitest-environment jsdom
import type { Transaction } from '@mysten/sui/transactions';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SOL_DEST, createSolanaFixtureReader, createSuiFixtureReader } from '../../test/chain-fixtures.ts';
import { SOLANA, SUI, evmNetworkOf, mint } from '../../test/payments.ts';
import { solanaNode } from '../../test/solana-rpc.ts';
import { evmWallet } from '../../test/wallets.ts';
import { runPaymentPipeline, type VerifiedPayment } from '../pipeline.ts';
import { readLastWallet } from '../wallets/browser-wallets.ts';
import { sendPayment } from './send-payment.ts';

async function verify(id: string, reader: unknown): Promise<VerifiedPayment> {
  const res = await runPaymentPipeline(id, { openReader: () => reader });
  if (!res.ok) throw new Error(`unexpected stop: ${res.stop.kind}`);
  return res;
}

afterEach(() => {
  localStorage.clear();
});

describe('sendPayment', () => {
  it('refreshes an EVM wallet after a transfer that failed', async () => {
    const minted = await mint();
    const payment = await verify(minted.id, evmNetworkOf(minted));
    const refresh = vi.fn();
    const provider = evmWallet(8453, () => {
      throw new Error('rejected');
    });

    await expect(
      sendPayment(
        {
          id: 'mm',
          name: 'MetaMask',
          preferenceKey: 'io.metamask',
          icon: undefined,
          connection: undefined,
          family: 'eip155',
          provider,
          refresh,
        },
        { payment, amount: 25_000_000n, options: {} },
      ),
    ).rejects.toThrow('rejected');
    expect(refresh).toHaveBeenCalledOnce();
    expect(readLastWallet('eip155')).toBe('io.metamask');
  });

  it('switches an EVM wallet that is on another network, and sends nothing yet', async () => {
    const minted = await mint();
    const payment = await verify(minted.id, evmNetworkOf(minted));
    const send = vi.fn(() => `0x${'ab'.repeat(32)}`);
    const refresh = vi.fn();

    const outcome = await sendPayment(
      {
        id: 'mm',
        name: 'MetaMask',
        preferenceKey: 'io.metamask',
        icon: undefined,
        connection: undefined,
        family: 'eip155',
        provider: evmWallet(1, send),
        refresh,
      },
      { payment, amount: 25_000_000n, options: {} },
    );

    expect(outcome).toEqual({ kind: 'switched' });
    expect(send).not.toHaveBeenCalled();
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('sends SUI, remembers the wallet, and refreshes after sending', async () => {
    const minted = await mint({ network: SUI, asset: 'SUI', amount: 1_000_000_000n });
    const payment = await verify(minted.id, createSuiFixtureReader());
    const signAndExecuteTransaction = vi.fn(() => Promise.resolve({ digest: 'SuiNativeDigest1' }));
    const refresh = vi.fn();

    const outcome = await sendPayment(
      {
        id: 'slush',
        name: 'Slush',
        preferenceKey: 'slush',
        icon: undefined,
        connection: undefined,
        family: 'sui',
        isSingleFamily: true,
        refresh,
        adapter: {
          name: 'Slush',
          chains: ['sui:mainnet'],
          isSingleFamily: true,
          capabilities: { canPay: true, canSignIn: true },
          accounts: [],
          connect: () => Promise.resolve([{ address: `0x${'1'.repeat(64)}` }]),
          signPersonalMessage: () => Promise.resolve({ signature: '' }),
          signAndExecuteTransaction,
        },
      },
      { payment, amount: 1_000_000_000n, options: {} },
    );

    expect(outcome).toEqual({ kind: 'sent', hash: 'SuiNativeDigest1', executionMode: 'direct-settle' });
    expect(signAndExecuteTransaction).toHaveBeenCalledOnce();
    expect(refresh).toHaveBeenCalledOnce();
    expect(readLastWallet('sui')).toBe('slush');
  });

  it('forwards rpcOverrideUrls and fetchFn when a Sui token payment resolves coins', async () => {
    const minted = await mint({ network: SUI, asset: 'USDC', amount: 25_000_000n });
    const payment = await verify(minted.id, createSuiFixtureReader());
    const coinObject = {
      address: `0x${'22'.repeat(32)}`,
      version: 1,
      digest: '11111111111111111111111111111111',
      contents: { json: { balance: '30000000' } },
    };
    const fetchFn = vi.fn<typeof fetch>(() =>
      Promise.resolve(
        Response.json({
          data: {
            address: {
              balance: { totalBalance: '30000000', coinBalance: '30000000', addressBalance: '0' },
              objects: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [coinObject] },
            },
          },
        }),
      ),
    );
    const signAndExecuteTransaction = vi.fn(
      async (input: { readonly transaction: unknown }) => {
        await (input.transaction as Transaction).toJSON();
        return { digest: 'SuiTokenDigest1' };
      },
    );

    const outcome = await sendPayment(
      {
        id: 'slush',
        name: 'Slush',
        preferenceKey: 'slush',
        icon: undefined,
        connection: undefined,
        family: 'sui',
        isSingleFamily: true,
        refresh: vi.fn(),
        adapter: {
          name: 'Slush',
          chains: ['sui:mainnet'],
          isSingleFamily: true,
          capabilities: { canPay: true, canSignIn: true },
          accounts: [],
          connect: () => Promise.resolve([{ address: `0x${'1'.repeat(64)}` }]),
          signPersonalMessage: () => Promise.resolve({ signature: '' }),
          signAndExecuteTransaction,
        },
      },
      {
        payment,
        amount: 25_000_000n,
        options: { rpcOverrideUrls: { [SUI]: ['https://override.sui.example/graphql'] }, fetchFn },
      },
    );

    expect(outcome).toEqual({ kind: 'sent', hash: 'SuiTokenDigest1', executionMode: 'direct-settle' });
    expect(fetchFn).toHaveBeenCalled();
    expect(fetchFn.mock.calls[0]?.[0]).toBe('https://override.sui.example/graphql');
  });

  it('asks no node for the token program of a listed Solana token and refreshes afterwards', async () => {
    const minted = await mint({ network: SOLANA, asset: 'USDC', amount: 25_000_000n });
    const payment = await verify(minted.id, createSolanaFixtureReader());
    const signTransaction = vi.fn(({ transaction }: { readonly transaction: Uint8Array }) =>
      Promise.resolve({ signedTransaction: transaction }),
    );
    const fetchFn = vi.fn(solanaNode('SolanaListedSig1'));
    const refresh = vi.fn();

    const outcome = await sendPayment(
      {
        id: 'phantom',
        name: 'Phantom',
        preferenceKey: 'phantom',
        icon: undefined,
        connection: undefined,
        family: 'solana',
        isSingleFamily: true,
        refresh,
        adapter: {
          name: 'Phantom',
          chains: ['solana:mainnet'],
          isSingleFamily: true,
          capabilities: { canPay: true, canSignIn: true },
          connect: () => Promise.resolve({ publicKey: { toBase58: () => SOL_DEST } }),
          signTransaction,
        },
      },
      { payment, amount: 25_000_000n, options: { fetchFn } },
    );

    expect(outcome).toMatchObject({ kind: 'sent', executionMode: 'direct-settle' });
    const rpcMethods = fetchFn.mock.calls.map(
      ([, init]) => (JSON.parse((init?.body as string | undefined) ?? '{}') as { method?: string }).method,
    );
    expect(rpcMethods).not.toContain('getAccountInfo');
    expect(refresh).toHaveBeenCalledOnce();
    expect(readLastWallet('solana')).toBe('phantom');
  });
});
