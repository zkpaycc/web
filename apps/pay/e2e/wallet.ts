import type { Page } from '@playwright/test';

export const WALLET_ACCOUNT = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8';
export const SENT_HASH = `0x${'11'.repeat(32)}`;

export interface WalletCall {
  readonly method: string;
  readonly params?: unknown;
}

export async function installWallet(page: Page, name: string): Promise<() => Promise<readonly WalletCall[]>> {
  await page.addInitScript(
    ({ walletName, account, hash }) => {
      const calls: WalletCall[] = [];
      Object.assign(window, { walletCalls: calls });
      const answers: Readonly<Record<string, unknown>> = {
        eth_accounts: [account],
        eth_requestAccounts: [account],
        eth_chainId: '0x2105',
        eth_sendTransaction: hash,
      };
      const provider = {
        request: (call: WalletCall) => {
          calls.push(call);
          return Promise.resolve(answers[call.method] ?? null);
        },
      };
      window.addEventListener('eip6963:requestProvider', () => {
        const info = { uuid: walletName, name: walletName, icon: '', rdns: 'test.wallet' };
        window.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail: { info, provider } }));
      });
    },
    { walletName: name, account: WALLET_ACCOUNT, hash: SENT_HASH },
  );
  return () => page.evaluate(() => (window as unknown as { walletCalls: WalletCall[] }).walletCalls);
}
