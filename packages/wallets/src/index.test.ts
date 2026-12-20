// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import {
  ERC20_TRANSFER_SELECTOR,
  WALLETS_PACKAGE_NAME,
  buildCaip122Message,
  buildEvmPayerTransferTx,
  buildEvmSiweMessage,
  discoverEip6963Wallets,
  encodeBase58,
  watchEvmWalletEvents,
  type Eip1193Provider,
} from './index.ts';

describe('@zkpay/wallets (WAL-08, D-71, D-93, D-123)', () => {
  it('builds strictly transfer-only EVM transactions (never approve or permit)', () => {
    expect(WALLETS_PACKAGE_NAME).toBe('@zkpay/wallets');

    const nativeTx = buildEvmPayerTransferTx({
      chainId: 8453,
      from: '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266',
      depositAddress: '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC',
      amountAtomic: 100_000_000_000_000_000n,
      tokenAddress: null,
    });
    expect(nativeTx.data).toBe('0x');
    expect(nativeTx.value).toBe('0x16345785d8a0000');

    const erc20Tx = buildEvmPayerTransferTx({
      chainId: 8453,
      from: '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266',
      depositAddress: '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC',
      amountAtomic: 25_000_000n,
      tokenAddress: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
    });
    expect(erc20Tx.value).toBe('0x0');
    expect(erc20Tx.data.startsWith(ERC20_TRANSFER_SELECTOR)).toBe(true);
    // Must NEVER be approve (0x095ea7b3) or permit (0xd505accf)
    expect(erc20Tx.data.startsWith('0x095ea7b3')).toBe(false);
    expect(erc20Tx.data.startsWith('0xd505accf')).toBe(false);
  });

  it('builds valid SIWE (viem/siwe) and CAIP-122 messages for Solana and Sui', () => {
    const siwe = buildEvmSiweMessage({
      domain: 'app.zkpay.cc',
      address: '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266',
      uri: 'https://app.zkpay.cc',
      chainId: 8453,
      nonce: 'abc123456789',
    });
    expect(siwe).toContain('app.zkpay.cc wants you to sign in with your Ethereum account:');
    expect(siwe).toContain('Nonce: abc123456789');

    const caip = buildCaip122Message({
      domain: 'app.zkpay.cc',
      address: '7Wx3DummySolanaAddress999999999999999999999',
      uri: 'https://app.zkpay.cc',
      chainId: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp',
      nonce: 'solnonce123',
    });
    expect(caip).toContain('Chain ID: solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp');
    expect(caip).toContain('Nonce: solnonce123');
    expect(encodeBase58(new Uint8Array([0, 1, 2]))).toBe('15T');
  });

  it('discovers EIP-6963 providers and forwards accountsChanged / disconnect events', () => {
    const listeners = new Map<string, (...args: unknown[]) => void>();
    const fakeProvider: Eip1193Provider = {
      request: vi.fn(),
      on: (ev, fn) => {
        listeners.set(ev, fn);
      },
      removeListener: (ev) => {
        listeners.delete(ev);
      },
    };

    const respond = (): void => {
      window.dispatchEvent(
        new CustomEvent('eip6963:announceProvider', {
          detail: {
            info: { uuid: 'rabby-1', name: 'Rabby Wallet', icon: '', rdns: 'io.rabby' },
            provider: fakeProvider,
          },
        }),
      );
    };
    window.addEventListener('eip6963:requestProvider', respond);
    const wallets = discoverEip6963Wallets(window);
    window.removeEventListener('eip6963:requestProvider', respond);

    expect(wallets).toHaveLength(1);
    expect(wallets[0]?.name).toBe('Rabby Wallet');

    const onAccountsChanged = vi.fn();
    const onDisconnect = vi.fn();
    const unsub = watchEvmWalletEvents(fakeProvider, {
      onAccountsChanged,
      onChainChanged: vi.fn(),
      onDisconnect,
    });
    listeners.get('accountsChanged')?.([]);
    listeners.get('disconnect')?.();
    expect(onAccountsChanged).toHaveBeenCalledWith([]);
    expect(onDisconnect).toHaveBeenCalledTimes(1);
    unsub();
    expect(listeners.size).toBe(0);
  });
});
