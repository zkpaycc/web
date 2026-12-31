// @vitest-environment jsdom
import { Transaction } from '@mysten/sui/transactions';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  SOL_DEST,
  SUI_COIN_ID,
  SUI_PACKAGE_ID,
  SUI_REGISTRY_ID,
  createSolanaFixtureReader,
  createSuiFixtureReader,
  suiNode,
} from '../../test/chain-fixtures.ts';
import { SOLANA, SUI, evmNetworkOf, mint } from '../../test/payments.ts';
import { toBase64 } from '../../test/solana-logs.ts';
import { solanaNode } from '../../test/solana-rpc.ts';
import { verify } from '../../test/verified-payment.ts';
import { evmWallet, slush } from '../../test/wallets.ts';
import { readLastWallet } from '../wallets/browser-wallets.ts';
import { sendPayment } from './send-payment.ts';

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

    const outcome = await sendPayment(slush({ signAndExecuteTransaction, refresh }), {
      payment,
      amount: 1_000_000_000n,
      options: {},
    });

    expect(outcome).toEqual({ kind: 'sent', hash: 'SuiNativeDigest1', executionMode: 'direct-settle' });
    expect(signAndExecuteTransaction).toHaveBeenCalledOnce();
    expect(refresh).toHaveBeenCalledOnce();
    expect(readLastWallet('sui')).toBe('slush');
  });

  describe('in a Sui token', () => {
    const NODE = 'https://override.sui.example/graphql';

    async function payUsdc(isContractBusy: boolean) {
      const minted = await mint({ network: SUI, asset: 'USDC', amount: 25_000_000n });
      const payment = await verify(minted.id, createSuiFixtureReader());
      const fetchFn = vi.fn(suiNode(() => ({ balance: 30_000_000n })));
      let sent = '';
      const wallet = slush({
        signAndExecuteTransaction: async ({ transaction }) => {
          sent = await (transaction as Transaction).toJSON();
          return { digest: 'SuiTokenDigest1' };
        },
      });
      const options = { rpcOverrideUrls: { [SUI]: [NODE] }, fetchFn };

      const outcome = await sendPayment(wallet, { payment, amount: 25_000_000n, isContractBusy, options });

      const { commands, inputs } = Transaction.from(sent).getData();
      return { payment, outcome, fetchFn, commands, inputs: JSON.stringify(inputs) };
    }

    it('pays through the contract, which takes nothing but the coin, its Registry and the terms', async () => {
      const { outcome, fetchFn, commands, inputs } = await payUsdc(false);

      expect(outcome).toEqual({ kind: 'sent', hash: 'SuiTokenDigest1', executionMode: 'direct-settle' });
      expect(fetchFn.mock.calls[0]?.[0]).toBe(NODE);
      const [call] = commands.flatMap(({ MoveCall }) => MoveCall ?? []);
      expect(call).toMatchObject({ package: SUI_PACKAGE_ID, module: 'deposit', function: 'pay' });
      expect(call?.arguments).toHaveLength(4);
      expect(inputs).toContain(SUI_COIN_ID);
      expect(inputs).toContain(SUI_REGISTRY_ID);
    });

    it('sends the coin itself to the payment address while the contract is busy', async () => {
      const { payment, outcome, commands, inputs } = await payUsdc(true);

      expect(outcome).toEqual({ kind: 'sent', hash: 'SuiTokenDigest1', executionMode: 'plain-transfer' });
      expect(commands.map(({ $kind }) => $kind)).toEqual(['SplitCoins', 'TransferObjects']);
      expect(inputs).toContain(SUI_COIN_ID);
      expect(inputs).toContain(toBase64(payment.deposit.raw));
      expect(inputs).not.toContain(SUI_REGISTRY_ID);
    });
  });

  it('pays the merchant directly in a listed Solana token and refreshes the wallet afterwards', async () => {
    const minted = await mint({ network: SOLANA, asset: 'USDC', amount: 25_000_000n });
    const payment = await verify(minted.id, createSolanaFixtureReader());
    const signTransaction = vi.fn(({ transaction }: { readonly transaction: Uint8Array }) =>
      Promise.resolve({ signedTransaction: transaction }),
    );
    const fetchFn = solanaNode('SolanaListedSig1');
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
    expect(refresh).toHaveBeenCalledOnce();
    expect(readLastWallet('solana')).toBe('phantom');
  });
});
