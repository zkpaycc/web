import { Buffer } from 'node:buffer';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, type Route } from '@playwright/test';
import { schemeConstants as evmSchemeConstants } from '@zkpay/sdk/evm';
import { mintId, type MintedId } from '@zkpay/sdk/mint';
import {
  SOL_DEST,
  SOL_MAINNET_GENESIS,
  SUI_DEST,
  buildActiveSnapshot,
  publishedSolanaElf,
  publishedSuiModule,
  solanaProgramAccounts,
  suiGraphqlData,
  withLastByteChanged,
} from '../test/chain-fixtures.ts';
import { isZkpayHost } from './zkpay-hosts.ts';

export const MERCHANT_DEST = '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC';
export const BASE_USDC_CONTRACT = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
export const NEWEST_CONFIRMED_BLOCK = 37;

export interface E2eGoldenIds {
  readonly evmBaseUsdc: MintedId;
  readonly evmBaseEth: MintedId;
  readonly solanaUsdc: MintedId;
  readonly suiUsdc: MintedId;
}

let cachedIds: Promise<E2eGoldenIds> | undefined;

export function getE2eGoldenIds(): Promise<E2eGoldenIds> {
  if (cachedIds === undefined) {
    const snap = buildActiveSnapshot();
    cachedIds = (async () => {
      const evmBaseUsdc = await mintId(
        { network: 'eip155:8453', asset: 'USDC', amount: 25_000_000n },
        { destination: MERCHANT_DEST, snapshot: snap },
      );
      const evmBaseEth = await mintId(
        { network: 'eip155:8453', asset: 'ETH', amount: 8_123_456_789_012_345n },
        { destination: MERCHANT_DEST, snapshot: snap },
      );
      const solanaUsdc = await mintId(
        { network: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp', asset: 'USDC', amount: 25_000_000n },
        { destination: SOL_DEST, snapshot: snap },
      );
      const suiUsdc = await mintId(
        { network: 'sui:mainnet', asset: 'USDC', amount: 25_000_000n },
        { destination: SUI_DEST, snapshot: snap },
      );
      return { evmBaseUsdc, evmBaseEth, solanaUsdc, suiUsdc };
    })();
  }
  return cachedIds;
}

export interface RpcMockOptions {
  readonly evmDepositAddress?: string;
  readonly mode?: 'healthy' | 'all-down' | 'evm-factory-mismatch' | 'replaced-contracts';
  readonly txMock?: Readonly<
    Record<
      string,
      {
        readonly networkHostIncludes: string;
        readonly kind: 'wrong_network' | 'failed' | 'wrong_address';
        readonly block?: number;
      }
    >
  >;
}

export async function installLocalFirstNetwork(
  page: Page,
  options: RpcMockOptions = {},
): Promise<{ readonly blockedZkpayRequests: string[]; readonly assertZeroZkpayRequests: () => void }> {
  const blockedZkpayRequests: string[] = [];
  const mode = options.mode ?? 'healthy';
  const isReplaced = mode === 'replaced-contracts';
  const solanaAccounts = solanaProgramAccounts(
    isReplaced ? { elf: withLastByteChanged(publishedSolanaElf()) } : {},
  );
  const suiModule = isReplaced ? withLastByteChanged(publishedSuiModule()) : publishedSuiModule();
  const evmDepositHex32 =
    options.evmDepositAddress !== undefined
      ? `0x${options.evmDepositAddress.replace(/^0x/i, '').toLowerCase().padStart(64, '0')}`
      : '0x0000000000000000000000000000000000000000000000000000000000000000';

  const handler = async (route: Route): Promise<void> => {
    const req = route.request();
    const urlStr = req.url();
    let parsed: URL;
    try {
      parsed = new URL(urlStr);
    } catch {
      await route.continue();
      return;
    }

    // Allow local app origin and file://
    if (
      parsed.protocol === 'file:' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === 'localhost'
    ) {
      await route.continue();
      return;
    }

    // Strictly block and record any request to zkpay hosts (`TEST-04`)
    if (isZkpayHost(parsed.hostname)) {
      blockedZkpayRequests.push(urlStr);
      await route.abort('blockedbyclient');
      return;
    }

    if (mode === 'all-down') {
      await route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"down"}' });
      return;
    }

    // Mock Sui GraphQL RPC
    if (parsed.hostname.includes('sui.io')) {
      await route.fulfill({ json: { data: suiGraphqlData(req.postData() ?? '', { module: suiModule }) } });
      return;
    }

    // Mock Solana JSON-RPC
    if (parsed.hostname.includes('solana')) {
      const body = JSON.parse(req.postData() ?? '{}') as { id?: number; method?: string; params?: unknown[] };
      const id = body.id ?? 1;
      if (body.method === 'getGenesisHash') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ jsonrpc: '2.0', id, result: SOL_MAINNET_GENESIS }),
        });
        return;
      }
      if (body.method === 'getAccountInfo') {
        const addr = typeof body.params?.[0] === 'string' ? body.params[0] : '';
        const account = solanaAccounts.get(addr);
        const value =
          account === undefined
            ? null
            : {
                lamports: Number(account.lamports),
                owner: account.owner,
                executable: account.executable,
                data: [Buffer.from(account.data).toString('base64'), 'base64'],
              };
        await route.fulfill({ json: { jsonrpc: '2.0', id, result: { value } } });
        return;
      }
      if (body.method === 'getMinimumBalanceForRentExemption') {
        const size = Number(body.params?.[0] ?? 0);
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ jsonrpc: '2.0', id, result: size === 0 ? 329_600 : 754_000 }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ jsonrpc: '2.0', id, result: { value: 0 } }),
      });
      return;
    }

    // Mock EVM JSON-RPC
    const body = JSON.parse(req.postData() ?? '{}') as { id?: number; method?: string; params?: unknown[] };
    const id = body.id ?? 1;

    if (body.method === 'eth_getCode') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ jsonrpc: '2.0', id, result: '0x6080' }),
      });
      return;
    }

    if (body.method === 'eth_call') {
      const callObj = (body.params?.[0] ?? {}) as { to?: string; data?: string };
      const hasStateOverride = body.params !== undefined && body.params.length >= 3;
      if (hasStateOverride) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ jsonrpc: '2.0', id, result: '0x01' }),
        });
        return;
      }
      // depositAddress(address,bytes32) selector: 0x... (factory call)
      const factoryLower = evmSchemeConstants().factory.toLowerCase();
      if (callObj.to?.toLowerCase() === factoryLower) {
        const isSecondary = parsed.hostname.includes('publicnode');
        const out =
          mode === 'evm-factory-mismatch' && isSecondary
            ? '0x000000000000000000000000000000000000000000000000000000000000dead'
            : evmDepositHex32;
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ jsonrpc: '2.0', id, result: out }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          jsonrpc: '2.0',
          id,
          result: '0x0000000000000000000000000000000000000000000000000000000000000000',
        }),
      });
      return;
    }

    if (body.method === 'eth_getTransactionByHash' || body.method === 'eth_getTransactionReceipt') {
      const txHash = (typeof body.params?.[0] === 'string' ? body.params[0] : '').toLowerCase();
      const mockSpec = options.txMock?.[txHash];
      if (mockSpec === undefined || !parsed.hostname.includes(mockSpec.networkHostIncludes)) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ jsonrpc: '2.0', id, result: null }),
        });
        return;
      }
      const blockNumber = `0x${(mockSpec.block ?? 1).toString(16)}`;
      if (body.method === 'eth_getTransactionByHash') {
        const to =
          mockSpec.kind === 'wrong_network'
            ? (options.evmDepositAddress ?? MERCHANT_DEST)
            : mockSpec.kind === 'wrong_address'
              ? '0x1234567890123456789012345678901234567890'
              : BASE_USDC_CONTRACT;
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            jsonrpc: '2.0',
            id,
            result: { to, value: mockSpec.kind === 'failed' ? '0x0' : '0x100', input: '0x', blockNumber },
          }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          jsonrpc: '2.0',
          id,
          result: {
            status: mockSpec.kind === 'failed' ? '0x0' : '0x1',
            blockNumber,
            logs: [],
          },
        }),
      });
      return;
    }

    if (body.method === 'eth_getBlockByNumber') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ jsonrpc: '2.0', id, result: { number: `0x${NEWEST_CONFIRMED_BLOCK.toString(16)}` } }),
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ jsonrpc: '2.0', id, result: '0x0' }),
    });
  };

  await page.route('**/*', handler);
  return {
    blockedZkpayRequests,
    assertZeroZkpayRequests: () => {
      expect(blockedZkpayRequests, 'Zero requests to zkpay hosts allowed in local-first mode').toEqual([]);
    },
  };
}

/** The checkout card hides what does not fit in it, so the page alone would not get wider. */
export function pixelsCutOff(page: Page): Promise<number> {
  return page.evaluate(() => {
    const boxes = [document.documentElement, ...document.querySelectorAll('.zk-checkout-card')];
    return Math.max(...boxes.map((box) => box.scrollWidth - box.clientWidth));
  });
}

export async function assertAccessible(page: Page, contextLabel: string): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const severe = results.violations.filter(
    (v) => v.impact === 'critical' || v.impact === 'serious',
  );
  expect(
    severe,
    `${contextLabel}: critical/serious axe violations:\n${JSON.stringify(severe, null, 2)}`,
  ).toEqual([]);
  expect(
    results.violations,
    `${contextLabel}: all axe violations:\n${JSON.stringify(results.violations, null, 2)}`,
  ).toEqual([]);
}
