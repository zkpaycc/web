import { describe, expect, it, vi } from 'vitest';
import { createSolanaFixtureReader, createSuiFixtureReader } from '../../../test/chain-fixtures.ts';
import { SOLANA, SUI, evmNetworkOf, mint } from '../../../test/payments.ts';
import { everythingOpen } from '../../../test/registries.ts';
import { evmWallet } from '../../../test/wallets.ts';
import { runPaymentPipeline, type VerifiedPayment } from '../../pipeline.ts';
import { createTokenAccount, forwardMoney } from './send-forward.ts';

async function verify(id: string, reader: unknown): Promise<VerifiedPayment> {
  const res = await runPaymentPipeline(id, { registry: everythingOpen(), openReader: () => reader });
  if (!res.ok) throw new Error(`unexpected stop: ${res.stop.kind}`);
  return res;
}

describe('forwarding from a wallet', () => {
  it('opens no token account for an EVM payment or a payment in SOL', async () => {
    const [evmMinted, solNativeMinted] = await Promise.all([
      mint(),
      mint({ network: SOLANA, asset: 'SOL', amount: 10_000_000n }),
    ]);
    const [evmPayment, solNativePayment] = await Promise.all([
      verify(evmMinted.id, evmNetworkOf(evmMinted, 25_000_000n)),
      verify(solNativeMinted.id, createSolanaFixtureReader()),
    ]);
    const refresh = vi.fn();

    await expect(
      createTokenAccount(
        {
          id: 'mm',
          name: 'MetaMask',
          preferenceKey: 'io.metamask',
          icon: undefined,
          connection: undefined,
          family: 'eip155',
          provider: evmWallet(8453, () => '0x1'),
          refresh,
        },
        { payment: evmPayment, options: {} },
      ),
    ).rejects.toThrow('Only a token payment on Solana has a token account');

    await expect(
      createTokenAccount(
        {
          id: 'ph',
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
            connect: () => Promise.resolve({ publicKey: { toBase58: () => '11111111111111111111111111111111' } }),
            signTransaction: ({ transaction }) => Promise.resolve({ signedTransaction: transaction }),
          },
        },
        { payment: solNativePayment, options: {} },
      ),
    ).rejects.toThrow('Only a token payment on Solana has a token account');
  });

  it('says so when a Sui wallet opens no account', async () => {
    const suiMinted = await mint({ network: SUI });
    const payment = await verify(suiMinted.id, createSuiFixtureReader());

    await expect(
      forwardMoney(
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
            connect: () => Promise.resolve([]),
            signPersonalMessage: () => Promise.resolve({ signature: '' }),
            signAndExecuteTransaction: () => Promise.resolve({ digest: 'x' }),
          },
        },
        { payment, options: {} },
      ),
    ).rejects.toThrow('Slush returned no account');
  });

  it('refreshes an EVM wallet after a forward that failed', async () => {
    const evmMinted = await mint();
    const payment = await verify(evmMinted.id, evmNetworkOf(evmMinted, 25_000_000n));
    const refresh = vi.fn();

    await expect(
      forwardMoney(
        {
          id: 'mm',
          name: 'MetaMask',
          preferenceKey: 'io.metamask',
          icon: undefined,
          connection: undefined,
          family: 'eip155',
          provider: evmWallet(8453, () => {
            throw new Error('sweep failed');
          }),
          refresh,
        },
        { payment, options: {} },
      ),
    ).rejects.toThrow('sweep failed');
    expect(refresh).toHaveBeenCalledOnce();
  });
});
