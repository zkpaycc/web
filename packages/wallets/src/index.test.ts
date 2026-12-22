// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import {
  COMPUTE_BUDGET_PROGRAM_ID,
  ERC20_TRANSFER_SELECTOR,
  WALLETS_PACKAGE_NAME,
  buildCaip122Message,
  buildComputeUnitLimitInstruction,
  buildEvmPayerTransferTx,
  buildEvmSiweMessage,
  buildSolanaPayerTransferInstructions,
  buildSuiPayerTransferTx,
  compileSolanaTransaction,
  decodeBase58,
  decodeSolanaTransaction,
  discoverEip6963Wallets,
  discoverSolanaWallets,
  discoverSuiWallets,
  encodeBase58,
  sendSolanaPayerTransfer,
  sendSuiPayerTransfer,
  verifySignedSolanaTransferTransaction,
  watchEvmWalletEvents,
  type Eip1193Provider,
  type WalletStandardWallet,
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
    expect(encodeBase58(new Uint8Array(32))).toBe('1'.repeat(32));
    expect(decodeBase58('1'.repeat(32))).toEqual(new Uint8Array(32));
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

  it('WAL-08, PAY-11 & PAY-13: discovers Solana & Sui Wallet Standard wallets with injected fallback without breaking EIP-6963', async () => {
    const solAddr = 'GthHv5Dkk15SvJVU1uPhChJDwSEQKpqkqzkgNouJQC2m';
    const suiAddr = '0x000000000000000000000000000000000000000000000000000000000000000d';

    const solStandard: WalletStandardWallet = {
      name: 'Phantom',
      chains: ['solana:mainnet', 'solana:devnet'],
      accounts: [
        {
          address: solAddr,
          publicKey: decodeBase58(solAddr),
          chains: ['solana:mainnet', 'solana:devnet'],
          features: ['solana:signTransaction', 'solana:signMessage'],
        },
      ],
      features: {
        'standard:connect': {
          connect: vi.fn().mockResolvedValue({
            accounts: [
              {
                address: solAddr,
                publicKey: decodeBase58(solAddr),
                chains: ['solana:mainnet'],
                features: ['solana:signTransaction'],
              },
            ],
          }),
        },
        'solana:signTransaction': {
          supportedTransactionVersions: ['legacy', 0],
          signTransaction: vi.fn().mockImplementation((input: { transaction: Uint8Array }) =>
            Promise.resolve([{ signedTransaction: input.transaction }]),
          ),
        },
      },
    };

    const suiStandard: WalletStandardWallet = {
      name: 'Slush',
      chains: ['sui:mainnet', 'sui:testnet'],
      accounts: [
        {
          address: suiAddr,
          publicKey: new Uint8Array(32).fill(1),
          chains: ['sui:mainnet', 'sui:testnet'],
          features: ['sui:signAndExecuteTransaction', 'sui:signPersonalMessage'],
        },
      ],
      features: {
        'standard:connect': {
          connect: vi.fn().mockResolvedValue({
            accounts: [
              {
                address: suiAddr,
                publicKey: new Uint8Array(32).fill(1),
                chains: ['sui:mainnet'],
                features: ['sui:signAndExecuteTransaction'],
              },
            ],
          }),
        },
        'sui:signPersonalMessage': {
          signPersonalMessage: vi.fn().mockResolvedValue({ signature: 'sui-sig-b64' }),
        },
        'sui:signAndExecuteTransaction': {
          signAndExecuteTransaction: vi.fn().mockResolvedValue({ digest: 'SuiTxDigest123' }),
        },
      },
    };

    const onAppReady = (ev: Event): void => {
      const detail = (ev as CustomEvent<{ register: (...w: WalletStandardWallet[]) => void }>).detail;
      detail.register(solStandard, suiStandard);
    };
    window.addEventListener('wallet-standard:app-ready', onAppReady);
    const solWallets = discoverSolanaWallets(window);
    const suiWallets = discoverSuiWallets(window);
    window.removeEventListener('wallet-standard:app-ready', onAppReady);

    expect(solWallets).toHaveLength(1);
    expect(solWallets[0]?.name).toBe('Phantom');
    expect(solWallets[0]?.source).toBe('wallet-standard');
    expect(solWallets[0]?.supportedTransactionVersions).toEqual(['legacy', 0]);

    expect(suiWallets).toHaveLength(1);
    expect(suiWallets[0]?.name).toBe('Slush');
    expect(suiWallets[0]?.source).toBe('wallet-standard');

    // Sui native + token PTB builder & execution via Wallet Standard adapter
    const suiNativeTx = await buildSuiPayerTransferTx({
      sender: suiAddr,
      depositAddress: '0x2222222222222222222222222222222222222222222222222222222222222222',
      amountAtomic: 1_000_000_000n,
      coinType: '0x2::sui::SUI',
    });
    expect(suiNativeTx).toBeDefined();

    const firstSuiWallet = suiWallets[0];
    expect(firstSuiWallet).toBeDefined();
    if (firstSuiWallet === undefined) throw new Error('expected sui wallet');
    const suiUsdcDigest = await sendSuiPayerTransfer({
      wallet: firstSuiWallet,
      chain: 'sui:mainnet',
      depositAddress: '0x2222222222222222222222222222222222222222222222222222222222222222',
      amountAtomic: 25_000_000n,
      coinType: '0xdba34672e30cb065b1f93e3ab55318768fd6fef66c15942c9f7cb846e2f900e7::usdc::USDC',
    });
    expect(suiUsdcDigest).toBe('SuiTxDigest123');
  });

  it('PAY-11 & D-172: builds Solana transfer tx with digest ref, allows wallet compute-budget edits, rejects tampered recipient/amount, and supports signAndSend fallback', async () => {
    const feePayer = 'GthHv5Dkk15SvJVU1uPhChJDwSEQKpqkqzkgNouJQC2m';
    const deposit = '7zkPay11111111111111111111111111111111111111';
    const attacker = '9zkPay22222222222222222222222222222222222222';
    const mint = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
    const tokenProg = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
    const refAddr = encodeBase58(new Uint8Array(32).fill(0xab));
    const blockhash = encodeBase58(new Uint8Array(32).fill(0x11));

    const { instructions, depositAta } = buildSolanaPayerTransferInstructions({
      feePayer,
      depositAddress: deposit,
      amountAtomic: 25_000_000n,
      referenceAddress: refAddr,
      token: { mint, tokenProgramId: tokenProg, decimals: 6 },
    });
    expect(instructions).toHaveLength(4);
    expect(depositAta).toBeDefined();
    if (depositAta === undefined) throw new Error('expected depositAta');

    const compiled = compileSolanaTransaction({
      version: 0,
      feePayer,
      recentBlockhash: blockhash,
      instructions,
    });
    const decoded = decodeSolanaTransaction(compiled);
    expect(decoded.version).toBe(0);
    expect(decoded.instructions).toHaveLength(4);
    expect(decoded.instructions[0]?.programId).toBe(COMPUTE_BUDGET_PROGRAM_ID);
    expect(decoded.instructions[3]?.accounts[4]).toEqual({
      address: refAddr,
      isSigner: false,
      isWritable: false,
    });

    // Wallet adjusts compute budget -> semantic check STILL passes (`D-172`)
    const walletAdjusted = compileSolanaTransaction({
      version: 0,
      feePayer,
      recentBlockhash: blockhash,
      instructions: [buildComputeUnitLimitInstruction(250_000), ...instructions.slice(1)],
    });
    expect(() => {
      verifySignedSolanaTransferTransaction(walletAdjusted, {
        depositAddress: deposit,
        amountAtomic: 25_000_000n,
        referenceAddress: refAddr,
        token: { mint, tokenProgramId: tokenProg, decimals: 6, depositAta },
      });
    }).not.toThrow();

    // Wallet tampers with transfer recipient -> semantic check REJECTS before broadcast!
    const { instructions: tamperedIxs } = buildSolanaPayerTransferInstructions({
      feePayer,
      depositAddress: attacker,
      amountAtomic: 25_000_000n,
      referenceAddress: refAddr,
      token: { mint, tokenProgramId: tokenProg, decimals: 6 },
    });
    const tamperedBytes = compileSolanaTransaction({
      version: 0,
      feePayer,
      recentBlockhash: blockhash,
      instructions: tamperedIxs,
    });
    expect(() => {
      verifySignedSolanaTransferTransaction(tamperedBytes, {
        depositAddress: deposit,
        amountAtomic: 25_000_000n,
        referenceAddress: refAddr,
        token: { mint, tokenProgramId: tokenProg, decimals: 6, depositAta },
      });
    }).toThrow(/Your wallet changed this payment/);

    // Fallback path: wallet exposing ONLY signAndSendTransaction succeeds cleanly
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          result: { value: { blockhash, lastValidBlockHeight: 1000 } },
        }),
        { status: 200 },
      ),
    );
    const sig = await sendSolanaPayerTransfer({
      wallet: {
        name: 'MobileWallet',
        supportedTransactionVersions: ['legacy'],
        connect: vi.fn().mockResolvedValue({ publicKey: { toBase58: () => feePayer } }),
        signAndSendTransaction: vi.fn().mockResolvedValue({ signature: 'SolFallbackSig999' }),
      },
      rpcUrl: 'https://solana-rpc.example',
      chain: 'solana:mainnet',
      depositAddress: deposit,
      amountAtomic: 500_000n,
      referenceAddress: refAddr,
      fetchFn: mockFetch,
    });
    expect(sig).toBe('SolFallbackSig999');
  });
});
