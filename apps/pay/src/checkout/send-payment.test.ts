import { describe, expect, it, vi } from 'vitest';
import { SOL_DEST, createSolanaFixtureReader, createSuiFixtureReader } from '../../test/chain-fixtures.ts';
import { SOLANA, SUI, evmNetworkOf, mint } from '../../test/payments.ts';
import { solanaNode } from '../../test/solana-rpc.ts';
import { evmWallet } from '../../test/wallets.ts';
import { runPaymentPipeline, type VerifiedPayment } from '../pipeline.ts';
import { sendPayment } from './send-payment.ts';

async function verify(id: string, reader: unknown): Promise<VerifiedPayment> {
  const res = await runPaymentPipeline(id, { openReader: () => reader });
  if (!res.ok) throw new Error(`unexpected stop: ${res.stop.kind}`);
  return res;
}

describe('sendPayment edge cases', () => {
  it('always refreshes an EVM wallet even when the transfer fails', async () => {
    const minted = await mint();
    const payment = await verify(minted.id, evmNetworkOf(minted));
    const refresh = vi.fn();
    const provider = evmWallet(8453, () => {
      throw new Error('rejected');
    });

    await expect(
      sendPayment(
        { id: 'mm', name: 'MetaMask', icon: undefined, connection: undefined, family: 'eip155', provider, refresh },
        { payment, amount: 25_000_000n, options: {} },
      ),
    ).rejects.toThrow('rejected');
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('returns switched without sending when EVM wallet is on another chain', async () => {
    const minted = await mint();
    const payment = await verify(minted.id, evmNetworkOf(minted));
    const send = vi.fn(() => `0x${'ab'.repeat(32)}`);
    const refresh = vi.fn();

    const outcome = await sendPayment(
      { id: 'mm', name: 'MetaMask', icon: undefined, connection: undefined, family: 'eip155', provider: evmWallet(1, send), refresh },
      { payment, amount: 25_000_000n, options: {} },
    );

    expect(outcome).toEqual({ kind: 'switched' });
    expect(send).not.toHaveBeenCalled();
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('sends native SUI using SUI_NATIVE_COIN_TYPE when contractAddress is absent', async () => {
    const minted = await mint({ network: SUI, asset: 'SUI', amount: 1_000_000_000n });
    const payment = await verify(minted.id, createSuiFixtureReader());
    const signAndExecuteTransaction = vi.fn(() => Promise.resolve({ digest: 'SuiNativeDigest1' }));

    const outcome = await sendPayment(
      {
        id: 'slush',
        name: 'Slush',
        icon: undefined,
        connection: undefined,
        family: 'sui',
        adapter: {
          name: 'Slush',
          accounts: [],
          connect: () => Promise.resolve([{ address: `0x${'1'.repeat(64)}`, chains: ['sui:mainnet'] }]),
          signPersonalMessage: () => Promise.resolve({ bytes: '', signature: '' }),
          signAndExecuteTransaction,
        },
      },
      { payment, amount: 1_000_000_000n, options: {} },
    );

    expect(outcome).toEqual({ kind: 'sent', hash: 'SuiNativeDigest1', executionMode: 'direct-settle' });
    expect(signAndExecuteTransaction).toHaveBeenCalledOnce();
  });

  it('uses registry tokenProgram on Solana listed tokens without calling fetchSolanaMintInfo', async () => {
    const minted = await mint({ network: SOLANA, asset: 'USDC', amount: 25_000_000n });
    const payment = await verify(minted.id, createSolanaFixtureReader());
    const signTransaction = vi.fn(({ transaction }: { readonly transaction: Uint8Array }) =>
      Promise.resolve({ signedTransaction: transaction }),
    );
    const fetchFn = vi.fn(solanaNode('SolanaListedSig1'));

    const outcome = await sendPayment(
      {
        id: 'phantom',
        name: 'Phantom',
        icon: undefined,
        connection: undefined,
        family: 'solana',
        adapter: {
          name: 'Phantom',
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
  });
});
