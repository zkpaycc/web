import { Buffer } from 'node:buffer';
import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, type Route } from '@playwright/test';
import { schemeConstants as evmSchemeConstants } from '@zkpay/family-evm';
import {
  BPF_LOADER_UPGRADEABLE_ID,
  decodeSolanaPubkeyRaw,
  schemeConstants as solanaSchemeConstants,
} from '@zkpay/family-solana';
import {
  parseSuiAddress,
  patchMoveModuleSelfAddress,
  schemeConstants as suiSchemeConstants,
} from '@zkpay/family-sui';
import { buildImmutablePublishTx } from '@zkpay/family-sui/sweep';
import { getSnapshot, type Snapshot } from '@zkpay/registry';
import { mintId, type MintedId } from '@zkpay/sdk';
import { isZkpayHost } from './zkpay-hosts.ts';

export const MERCHANT_DEST = '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC';
export const ALT_DEST = '0x90F79bf6EB2c4f870365E785982E1f101E93b906';
export const SOL_MAINNET_GENESIS = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d';
export const SOL_PROGRAM_ID = '7zkPay11111111111111111111111111111111111111';
export const SOL_PROGRAM_DATA_ID = 'BPFLoaderUpgradeab1e11111111111111111111112';
export const SOL_DEST = 'GthHv5Dkk15SvJVU1uPhChJDwSEQKpqkqzkgNouJQC2m';
export const SUI_MAINNET_CHAIN_ID = '4btiuiMPvEENsttpZC7CZ53DruC3MAgfznDbASZ7DR6S';
export const SUI_PACKAGE_ID = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
export const SUI_REGISTRY_ID = '0x1111111111111111111111111111111111111111111111111111111111111111';
export const SUI_DEST = '0x000000000000000000000000000000000000000000000000000000000000000d';
export const BASE_USDC_CONTRACT = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';

function buildActiveSnapshot(): Snapshot {
  const snap = structuredClone(getSnapshot());
  const evmC = evmSchemeConstants();
  for (const dep of snap.schemeDeployments) {
    if ((dep.caip2 === 'eip155:8453' || dep.caip2 === 'eip155:1') && dep.scheme === 'eip155/1') {
      dep.status = 'active';
      dep.anchor = evmC.factory;
      dep.treasury = evmC.treasury;
    }
  }
  const upsert = (caip2: string, scheme: string, anchor: string, treasury: string): void => {
    const existing = snap.schemeDeployments.find((d) => d.caip2 === caip2 && d.scheme === scheme);
    if (existing !== undefined) {
      existing.status = 'active';
      existing.anchor = anchor;
      existing.treasury = treasury;
    } else {
      snap.schemeDeployments.push({
        caip2,
        scheme,
        status: 'active',
        anchor,
        treasury,
        deployTx: '0x0',
        deployBlock: 1,
      });
    }
  };
  upsert(
    'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp',
    'solana/1',
    SOL_PROGRAM_ID,
    solanaSchemeConstants().treasury,
  );
  upsert('sui:mainnet', 'sui/1', SUI_REGISTRY_ID, suiSchemeConstants().treasury);
  return snap;
}

export interface E2eGoldenIds {
  readonly evmBaseUsdc: MintedId;
  readonly evmEthUsdcAltDest: MintedId;
  readonly solanaUsdc: MintedId;
  readonly suiUsdc: MintedId;
}

let cachedIds: Promise<E2eGoldenIds> | undefined;

export function getE2eGoldenIds(): Promise<E2eGoldenIds> {
  if (cachedIds === undefined) {
    const snap = buildActiveSnapshot();
    cachedIds = (async () => {
      const evmBaseUsdc = await mintId(
        { network: 'eip155:8453', asset: 'USDC', amount: '25.00' },
        { destination: MERCHANT_DEST, snapshot: snap },
      );
      const evmEthUsdcAltDest = await mintId(
        { network: 'eip155:1', asset: 'USDC', amount: '25.00' },
        { destination: ALT_DEST, snapshot: snap },
      );
      const solanaUsdc = await mintId(
        { network: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp', asset: 'USDC', amount: '25.00' },
        { destination: SOL_DEST, snapshot: snap },
      );
      const suiUsdc = await mintId(
        { network: 'sui:mainnet', asset: 'USDC', amount: '25.00' },
        { destination: SUI_DEST, snapshot: snap },
      );
      return { evmBaseUsdc, evmEthUsdcAltDest, solanaUsdc, suiUsdc };
    })();
  }
  return cachedIds;
}

function loadSolanaFixtureBase64(): {
  readonly programAccountB64: string;
  readonly programDataB64: string;
} {
  const elfPath = path.resolve(
    import.meta.dirname,
    '../test/fixtures/zkpay.so',
  );
  const committedElf = Uint8Array.from(fs.readFileSync(elfPath));

  const programAccountData = new Uint8Array(36);
  new DataView(programAccountData.buffer).setUint32(0, 2, true);
  programAccountData.set(decodeSolanaPubkeyRaw(SOL_PROGRAM_DATA_ID), 4);

  const programDataBytes = new Uint8Array(45 + committedElf.length);
  new DataView(programDataBytes.buffer).setUint32(0, 3, true);
  new DataView(programDataBytes.buffer).setBigUint64(4, 123_456_789n, true);
  programDataBytes[12] = 0;
  programDataBytes.set(committedElf, 45);

  return {
    programAccountB64: Buffer.from(programAccountData).toString('base64'),
    programDataB64: Buffer.from(programDataBytes).toString('base64'),
  };
}

function loadPatchedSuiModuleBase64(): string {
  const tx = buildImmutablePublishTx(SUI_DEST);
  const publishCmd = tx.getData().commands.find((cmd) => cmd.$kind === 'Publish');
  const modB64 = publishCmd?.$kind === 'Publish' ? publishCmd.Publish.modules[0] : undefined;
  if (modB64 === undefined) {
    throw new Error('Failed to load committed sui/1 module bytes from @zkpay/family-sui/sweep');
  }
  const rawModBytes = Buffer.from(modB64, 'base64');
  const patched = patchMoveModuleSelfAddress(new Uint8Array(rawModBytes), parseSuiAddress(SUI_PACKAGE_ID));
  return Buffer.from(patched).toString('base64');
}

export interface RpcMockOptions {
  readonly evmDepositAddress?: string;
  readonly mode?: 'healthy' | 'all-down' | 'evm-factory-mismatch';
  readonly txMock?: Readonly<Record<string, { readonly networkHostIncludes: string; readonly kind: 'wrong_network' | 'failed' | 'wrong_address' }>>;
}

export async function installLocalFirstNetwork(
  page: Page,
  options: RpcMockOptions = {},
): Promise<{ readonly blockedZkpayRequests: string[]; readonly assertZeroZkpayRequests: () => void }> {
  const blockedZkpayRequests: string[] = [];
  const solB64 = loadSolanaFixtureBase64();
  const suiModB64 = loadPatchedSuiModuleBase64();
  const mode = options.mode ?? 'healthy';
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
      const postBody = req.postData() ?? '';
      if (postBody.includes('chainIdentifier')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ data: { chainIdentifier: SUI_MAINNET_CHAIN_ID } }),
        });
        return;
      }
      if (postBody.includes('asMovePackage')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            data: {
              object: {
                address: SUI_PACKAGE_ID,
                previousTransaction: { effects: { objectChanges: { nodes: [] } } },
                asMovePackage: {
                  address: SUI_PACKAGE_ID,
                  linkage: [],
                  modules: { nodes: [{ name: 'deposit', bytes: suiModB64 }] },
                },
              },
            },
          }),
        });
        return;
      }
      if (postBody.includes('asMoveObject')) {
        const isRegistry = postBody.toLowerCase().includes(SUI_REGISTRY_ID.toLowerCase());
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            data: {
              object: isRegistry
                ? {
                    address: SUI_REGISTRY_ID,
                    version: 1,
                    digest: '11111111111111111111111111111111',
                    owner: { __typename: 'Shared' },
                    asMoveObject: { contents: { type: { repr: `${SUI_PACKAGE_ID}::deposit::Registry` } } },
                  }
                : null,
            },
          }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          data: {
            address: {
              balance: { totalBalance: '0', coinBalance: '0', addressBalance: '0' },
              objects: { nodes: [] },
            },
          },
        }),
      });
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
        if (addr === SOL_PROGRAM_ID) {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              jsonrpc: '2.0',
              id,
              result: {
                value: {
                  lamports: 1_000_000,
                  owner: BPF_LOADER_UPGRADEABLE_ID,
                  executable: true,
                  data: [solB64.programAccountB64, 'base64'],
                },
              },
            }),
          });
          return;
        }
        if (addr === SOL_PROGRAM_DATA_ID) {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              jsonrpc: '2.0',
              id,
              result: {
                value: {
                  lamports: 10_000_000,
                  owner: BPF_LOADER_UPGRADEABLE_ID,
                  executable: false,
                  data: [solB64.programDataB64, 'base64'],
                },
              },
            }),
          });
          return;
        }
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ jsonrpc: '2.0', id, result: { value: null } }),
        });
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
            result: { to, value: mockSpec.kind === 'failed' ? '0x0' : '0x100', blockNumber: '0x10' },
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
            blockNumber: '0x10',
            logs: [],
          },
        }),
      });
      return;
    }

    if (body.method === 'eth_blockNumber') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ jsonrpc: '2.0', id, result: '0x25' }),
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
