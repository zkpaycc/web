import type { Page } from '@playwright/test';

const WALLET_ACCOUNT = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8';
export const SENT_HASH = `0x${'11'.repeat(32)}`;
export const BATCH_ID = `0x${'22'.repeat(32)}`;

export interface WalletCall {
  readonly method: string;
  readonly params?: unknown;
}

export interface InstallWalletOptions {
  readonly rdns?: string;
  readonly atomicCapability?: 'supported' | 'ready' | 'unsupported';
  readonly sendCallsErrorCode?: number;
  readonly chainId?: number;
}

export async function installWallet(
  page: Page,
  name: string,
  options: InstallWalletOptions = {},
): Promise<() => Promise<readonly WalletCall[]>> {
  await page.addInitScript(
    ({ walletName, chainId, rdns, account, hash, batchId, atomicCapability, sendCallsErrorCode }) => {
      const calls: WalletCall[] = [];
      Object.assign(window, { walletCalls: calls });
      const answers: Readonly<Record<string, unknown>> = {
        eth_accounts: [account],
        eth_requestAccounts: [account],
        eth_chainId: chainId,
        eth_sendTransaction: hash,
        wallet_getCapabilities:
          atomicCapability === undefined || atomicCapability === 'unsupported'
            ? {}
            : { [chainId]: { atomic: { status: atomicCapability } } },
        wallet_getCallsStatus: {
          status: 200,
          receipts: [{ transactionHash: hash, status: '0x1', logs: [] }],
        },
      };
      const provider = {
        request: (call: WalletCall) => {
          calls.push(call);
          if (call.method === 'wallet_sendCalls') {
            if (sendCallsErrorCode !== undefined) {
              return Promise.reject(Object.assign(new Error('Unsupported batch'), { code: sendCallsErrorCode }));
            }
            return Promise.resolve({ id: batchId });
          }
          return Promise.resolve(answers[call.method] ?? null);
        },
      };
      window.addEventListener('eip6963:requestProvider', () => {
        const info = { uuid: walletName, name: walletName, icon: '', rdns };
        window.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail: { info, provider } }));
      });
    },
    {
      walletName: name,
      chainId: `0x${(options.chainId ?? 8453).toString(16)}`,
      rdns: options.rdns ?? `test.${name.toLowerCase().replaceAll(/\s+/g, '-')}`,
      account: WALLET_ACCOUNT,
      hash: SENT_HASH,
      batchId: BATCH_ID,
      atomicCapability: options.atomicCapability,
      sendCallsErrorCode: options.sendCallsErrorCode,
    },
  );
  return () => page.evaluate(() => (window as unknown as { walletCalls: WalletCall[] }).walletCalls);
}

export const SUI_SENT_DIGEST = 'SuiAtomicDigest1111111111111111111111111111';

export async function installSolanaWallet(
  page: Page,
  name: string,
  payerAddress: string,
  payerPublicKey: readonly number[],
): Promise<() => Promise<readonly (readonly number[])[]>> {
  await page.addInitScript(
    ({ walletName, address, pubkey }) => {
      const signedTxs: number[][] = [];
      Object.assign(window, { solanaSignedTxs: signedTxs });
      const accounts = [
        {
          address,
          publicKey: new Uint8Array(pubkey),
          chains: ['solana:mainnet', 'solana:devnet'],
          features: ['solana:signTransaction'],
        },
      ];
      const wallet = {
        name: walletName,
        chains: ['solana:mainnet', 'solana:devnet'],
        accounts,
        features: {
          'standard:connect': { connect: () => Promise.resolve({ accounts }) },
          'solana:signTransaction': {
            supportedTransactionVersions: ['legacy', 0],
            signTransaction: (input: { readonly transaction: Uint8Array }) => {
              signedTxs.push(Array.from(input.transaction));
              return Promise.resolve([{ signedTransaction: input.transaction }]);
            },
          },
        },
      };
      window.addEventListener('wallet-standard:app-ready', (event) => {
        (event as CustomEvent<{ readonly register: (w: unknown) => void }>).detail.register(wallet);
      });
    },
    { walletName: name, address: payerAddress, pubkey: payerPublicKey },
  );
  return () => page.evaluate(() => (window as unknown as { solanaSignedTxs: number[][] }).solanaSignedTxs);
}

export async function installSuiWallet(
  page: Page,
  name: string,
  payerAddress: string,
  options: { readonly chains?: readonly string[] } = {},
): Promise<() => Promise<readonly { readonly chain: string; readonly json: string }[]>> {
  await page.addInitScript(
    ({ walletName, address, digest, chains }) => {
      const txs: { chain: string; json: string }[] = [];
      Object.assign(window, { suiSentTxs: txs });
      const accounts = [
        {
          address,
          publicKey: new Uint8Array(32).fill(7),
          chains,
          features: ['sui:signAndExecuteTransaction'],
        },
      ];
      const wallet = {
        name: walletName,
        chains,
        accounts,
        features: {
          'standard:connect': { connect: () => Promise.resolve({ accounts }) },
          'sui:signAndExecuteTransaction': {
            signAndExecuteTransaction: async (input: {
              readonly chain: string;
              readonly transaction: { readonly toJSON: () => Promise<string> };
            }) => {
              const json = await input.transaction.toJSON();
              txs.push({ chain: input.chain, json });
              return { digest };
            },
          },
        },
      };
      window.addEventListener('wallet-standard:app-ready', (event) => {
        (event as CustomEvent<{ readonly register: (w: unknown) => void }>).detail.register(wallet);
      });
    },
    {
      walletName: name,
      address: payerAddress,
      digest: SUI_SENT_DIGEST,
      chains: options.chains ?? ['sui:mainnet', 'sui:testnet'],
    },
  );
  return () =>
    page.evaluate(
      () => (window as unknown as { suiSentTxs: { chain: string; json: string }[] }).suiSentTxs,
    );
}

export async function registerLateSuiWallet(
  page: Page,
  name: string,
  payerAddress: string,
  chains: readonly string[] = ['sui:mainnet', 'sui:testnet'],
): Promise<() => Promise<readonly { readonly chain: string; readonly json: string }[]>> {
  await page.evaluate(
    ({ walletName, address, digest, walletChains }) => {
      const txs: { chain: string; json: string }[] = [];
      Object.assign(window, { suiSentTxs: txs });
      const accounts = [
        {
          address,
          publicKey: new Uint8Array(32).fill(7),
          chains: walletChains,
          features: ['sui:signAndExecuteTransaction'],
        },
      ];
      const wallet = {
        name: walletName,
        chains: walletChains,
        accounts,
        features: {
          'standard:connect': { connect: () => Promise.resolve({ accounts }) },
          'sui:signAndExecuteTransaction': {
            signAndExecuteTransaction: async (input: {
              readonly chain: string;
              readonly transaction: { readonly toJSON: () => Promise<string> };
            }) => {
              const json = await input.transaction.toJSON();
              txs.push({ chain: input.chain, json });
              return { digest };
            },
          },
        },
      };
      window.dispatchEvent(
        new CustomEvent('wallet-standard:register-wallet', {
          detail: ({ register }: { readonly register: (w: unknown) => void }) => {
            register(wallet);
          },
        }),
      );
    },
    { walletName: name, address: payerAddress, digest: SUI_SENT_DIGEST, walletChains: chains },
  );
  return () =>
    page.evaluate(
      () => (window as unknown as { suiSentTxs: { chain: string; json: string }[] }).suiSentTxs,
    );
}
