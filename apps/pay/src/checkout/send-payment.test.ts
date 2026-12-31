// @vitest-environment jsdom
import { Transaction } from '@mysten/sui/transactions';
import { hexToBytes } from '@zkpay/core/bytes';
import type { SuiWalletAdapter } from '@zkpay/wallets';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  SOL_DEST,
  SUI_PACKAGE_ID,
  SUI_REGISTRY_ID,
  createSolanaFixtureReader,
  createSuiFixtureReader,
} from '../../test/chain-fixtures.ts';
import { SOLANA, SUI, evmNetworkOf, mint } from '../../test/payments.ts';
import { everythingOpen } from '../../test/registries.ts';
import { toBase64 } from '../../test/solana-logs.ts';
import { solanaNode } from '../../test/solana-rpc.ts';
import { evmWallet } from '../../test/wallets.ts';
import { runPaymentPipeline, type VerifiedPayment } from '../pipeline.ts';
import { readLastWallet, type BrowserWallet } from '../wallets/browser-wallets.ts';
import { sendPayment } from './send-payment.ts';

async function verify(id: string, reader: unknown): Promise<VerifiedPayment> {
  const res = await runPaymentPipeline(id, { registry: everythingOpen(), openReader: () => reader });
  if (!res.ok) throw new Error(`unexpected stop: ${res.stop.kind}`);
  return res;
}

function slush(
  signAndExecuteTransaction: SuiWalletAdapter['signAndExecuteTransaction'],
  refresh = vi.fn(),
): BrowserWallet {
  return {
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
  };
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

    const outcome = await sendPayment(slush(signAndExecuteTransaction, refresh), {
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
    const COIN_ID = `0x${'22'.repeat(32)}`;
    const coin = {
      address: COIN_ID,
      version: 1,
      digest: '11111111111111111111111111111111',
      owner: { __typename: 'AddressOwner' },
      contents: { json: { balance: '30000000' } },
    };
    const holdings = {
      balance: { totalBalance: '30000000', coinBalance: '30000000', addressBalance: '0' },
      objects: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [coin] },
    };

    async function payUsdc(isContractBusy: boolean) {
      const minted = await mint({ network: SUI, asset: 'USDC', amount: 25_000_000n });
      const payment = await verify(minted.id, createSuiFixtureReader());
      const fetchFn = vi.fn<typeof fetch>(() => Promise.resolve(Response.json({ data: { address: holdings } })));
      const read: string[] = [];
      const wallet = slush(async ({ transaction }) => {
        read.push(await (transaction as Transaction).toJSON());
        return { digest: 'SuiTokenDigest1' };
      });
      const options = { rpcOverrideUrls: { [SUI]: [NODE] }, fetchFn };

      const outcome = await sendPayment(wallet, { payment, amount: 25_000_000n, isContractBusy, options });

      const { commands, inputs } = Transaction.from(read[0] ?? '').getData();
      const objects = inputs.flatMap(({ Object: owned, UnresolvedObject: shared }) =>
        shared?.objectId ?? owned?.ImmOrOwnedObject?.objectId ?? [],
      );
      const values = inputs.flatMap(({ Pure }) => Pure?.bytes ?? []);
      return { payment, outcome, fetchFn, commands, objects, values };
    }

    it('pays through the contract, which takes nothing but the coin, its Registry and the terms', async () => {
      const { outcome, fetchFn, commands, objects } = await payUsdc(false);

      expect(outcome).toEqual({ kind: 'sent', hash: 'SuiTokenDigest1', executionMode: 'direct-settle' });
      expect(fetchFn.mock.calls[0]?.[0]).toBe(NODE);
      const [call] = commands.flatMap(({ MoveCall }) => MoveCall ?? []);
      expect(call).toMatchObject({ package: SUI_PACKAGE_ID, module: 'deposit', function: 'pay' });
      expect(call?.arguments).toHaveLength(4);
      expect(objects.toSorted()).toEqual([COIN_ID, SUI_REGISTRY_ID].toSorted());
    });

    it('sends the coin itself to the payment address while the contract is busy', async () => {
      const { payment, outcome, commands, objects, values } = await payUsdc(true);

      expect(outcome).toEqual({ kind: 'sent', hash: 'SuiTokenDigest1', executionMode: 'plain-transfer' });
      expect(commands.map(({ $kind }) => $kind)).toEqual(['SplitCoins', 'TransferObjects']);
      expect(objects).toEqual([COIN_ID]);
      expect(values).toContain(toBase64(hexToBytes(payment.deposit.address.slice(2))));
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
