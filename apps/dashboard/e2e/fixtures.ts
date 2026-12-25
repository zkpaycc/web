import { Buffer } from 'node:buffer';
import AxeBuilder from '@axe-core/playwright';
import { test as base, expect, type Page, type Route } from '@playwright/test';
import { API_URL, FakeApi } from '../test/fake-api.ts';
import { EvmTestWallet } from '../test/wallets.ts';

const LIVE_API = 'https://api.zkpay.cc';

interface WalletRequest {
  readonly method: string;
  readonly params?: readonly unknown[];
}

type WalletAnswer =
  | { readonly result: unknown }
  | { readonly error: { readonly message: string; readonly code: unknown } };

declare global {
  interface Window {
    askTestWallet: (request: WalletRequest) => Promise<WalletAnswer>;
  }
}

interface Extension {
  wallet: EvmTestWallet;
}

interface Fixtures {
  readonly api: FakeApi;
  readonly extension: Extension;
  readonly refusedByBrowser: string[];
}

export const test = base.extend<Fixtures>({
  api: async ({ context, baseURL }, use) => {
    const api = new FakeApi(baseURL ?? '');
    await context.route(`${LIVE_API}/**`, (route) => answerWith(api, route));
    await use(api);
  },
  extension: async ({ context }, use) => {
    const extension = { wallet: new EvmTestWallet(`0x${'11'.repeat(32)}`) };
    await context.exposeFunction('askTestWallet', (request: WalletRequest) =>
      askWallet(extension, request),
    );
    await context.addInitScript(offerTestWallet);
    await use(extension);
  },
  refusedByBrowser: [
    async ({ page }, use) => {
      const refused: string[] = [];
      page.on('console', (message) => {
        if (message.text().includes('Content Security Policy')) refused.push(message.text());
      });
      await use(refused);
      expect(refused).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

async function answerWith(api: FakeApi, route: Route): Promise<void> {
  const request = route.request();
  const answered = api.fetch(request.url().replace(LIVE_API, API_URL), {
    method: request.method(),
    headers: request.headers(),
    body: request.postData(),
  });
  const response = await answered.catch(() => undefined);
  if (response === undefined) {
    await route.abort();
    return;
  }
  await route.fulfill({
    status: response.status,
    contentType: response.headers.get('Content-Type') ?? '',
    body: Buffer.from(await response.arrayBuffer()),
  });
}

async function askWallet({ wallet }: Extension, request: WalletRequest): Promise<WalletAnswer> {
  try {
    return { result: await wallet.request(request) };
  } catch (error) {
    const { message, code } = error as Error & { readonly code?: unknown };
    return { error: { message, code } };
  }
}

/** Runs in the page, where it does what a wallet extension does (EIP-6963). */
function offerTestWallet(): void {
  const provider = {
    request: async (request: WalletRequest): Promise<unknown> => {
      const answer = await window.askTestWallet(request);
      if ('error' in answer) throw Object.assign(new Error(answer.error.message), answer.error);
      return answer.result;
    },
    on: () => undefined,
    removeListener: () => undefined,
  };
  const info = {
    uuid: '3f0e2c1a-5b7d-4e89-9a10-6c2d8f4b7e55',
    name: 'Test Wallet',
    rdns: 'cc.zkpay.test',
    icon: '',
  };
  window.addEventListener('eip6963:requestProvider', () => {
    window.dispatchEvent(
      new CustomEvent('eip6963:announceProvider', { detail: { info, provider } }),
    );
  });
}

export async function expectAccessible(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map(({ id, nodes }) => ({ id, where: nodes.map(({ html }) => html) }))).toEqual(
    [],
  );
}
