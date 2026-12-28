import { decodeId, encodeId, FAMILY_CODES } from '@zkpay/core';
import { createRegistryClient, getSnapshot, NETWORKS, type RegistryClient } from '@zkpay/registry';
import { describe, expect, it } from 'vitest';
import { MERCHANT, SOLANA, SUI, mint } from '../test/payments.ts';
import {
  PAY_ADAPTERS,
  addressUrl,
  isClosedForNewPayments,
  nativeDecimals,
  networkOf,
  resolvePaymentDisplay,
  sharesContract,
  transactionUrl,
} from './registry.ts';

const BASE = 'eip155:8453';

/** Has contracts only on Base. */
function registryWith(statuses: readonly string[]): RegistryClient {
  const snapshot = getSnapshot();
  const onBase = snapshot.schemeDeployments.find(({ caip2 }) => caip2 === BASE);
  const schemeDeployments = statuses.map((status, index) => ({
    ...(onBase ?? expect.unreachable()),
    scheme: `eip155/${String(index + 1)}`,
    status,
  }));
  return createRegistryClient({ ...snapshot, schemeDeployments });
}

describe('a network is closed for new payments', () => {
  it.each([
    [false, 'it has no contract', []],
    [false, 'its contract is only planned', ['planned']],
    [false, 'its contract is open', ['active']],
    [false, 'a new contract replaced the closed one', ['issuance-closed', 'active']],
    [true, 'its contract takes no new payments', ['issuance-closed']],
    [true, 'we no longer forward from its contract either', ['recovery-only']],
  ])('%s when %s', (isClosed, _when, statuses) => {
    expect(isClosedForNewPayments(BASE, registryWith(statuses))).toBe(isClosed);
  });
});

describe('registry helpers', () => {
  it('knows which networks share a deployed contract and which do not', () => {
    expect(sharesContract(NETWORKS.BASE_SEPOLIA, NETWORKS.SEPOLIA)).toBe(true);
    expect(sharesContract(NETWORKS.BASE_SEPOLIA, 'eip155:999999')).toBe(false);
    expect(sharesContract('eip155:999999', 'eip155:999999')).toBe(false);
  });

  it('builds explorer URLs and returns undefined for unknown networks', () => {
    expect(transactionUrl(BASE, '0xabc/1')).toBe('https://basescan.org/tx/0xabc%2F1');
    expect(addressUrl(BASE, '0xdef?x')).toBe('https://basescan.org/address/0xdef%3Fx');
    expect(transactionUrl('eip155:999999', '0xabc')).toBeUndefined();
    expect(addressUrl('eip155:999999', '0xabc')).toBeUndefined();
  });

  it('returns native decimals by family', () => {
    expect(nativeDecimals('eip155')).toBe(18);
    expect(nativeDecimals('solana')).toBe(9);
    expect(nativeDecimals('sui')).toBe(9);
    expect(nativeDecimals(undefined)).toBe(9);
  });

  it('resolves networkOf for both listed and unknown network refs', () => {
    const unknownEvm = decodeId(
      encodeId({
        family: FAMILY_CODES.eip155,
        scheme: 1,
        networkRef: Uint8Array.of(0x0f, 0x42, 0x3f),
        anchor: new Uint8Array(20).fill(1),
        destination: new Uint8Array(20).fill(2),
        nonce: new Uint8Array(16).fill(3),
      }),
    );
    expect(networkOf(unknownEvm)).toEqual({ caip2: 'eip155:999999', networkName: 'eip155:999999', testnet: false });
  });

  it('resolves payment display across EVM, Solana, Sui, native, and unlisted assets', async () => {
    const [evmUsdc, evmEth, solUsdc, suiUsdc, unlisted] = await Promise.all([
      mint({ asset: 'USDC' }),
      mint({ asset: 'ETH' }),
      mint({ network: SOLANA, asset: 'USDC' }),
      mint({ network: SUI, asset: 'USDC' }),
      mint({ asset: { address: MERCHANT, decimals: 6 } }),
    ]);

    const evmAdapter = PAY_ADAPTERS.getByFamily('eip155') ?? expect.unreachable();
    const solAdapter = PAY_ADAPTERS.getByFamily('solana') ?? expect.unreachable();
    const suiAdapter = PAY_ADAPTERS.getByFamily('sui') ?? expect.unreachable();

    const evmDisplay = resolvePaymentDisplay(decodeId(evmUsdc.id), evmAdapter);
    expect(evmDisplay.registryAsset?.symbol).toBe('USDC');
    expect(evmDisplay.assetRef.decimals).toBe(6);
    expect(evmDisplay.contractAddress).toMatch(/^0x[0-9a-fA-F]{40}$/);

    const ethDisplay = resolvePaymentDisplay(decodeId(evmEth.id), evmAdapter);
    expect(ethDisplay.contractAddress).toBeUndefined();
    expect(ethDisplay.assetRef.decimals).toBe(18);

    const solDisplay = resolvePaymentDisplay(decodeId(solUsdc.id), solAdapter);
    expect(solDisplay.registryAsset?.symbol).toBe('USDC');
    expect(solDisplay.contractAddress).toBeDefined();

    const suiDisplay = resolvePaymentDisplay(decodeId(suiUsdc.id), suiAdapter);
    expect(suiDisplay.registryAsset?.symbol).toBe('USDC');
    expect(suiDisplay.contractAddress).toContain('::');

    const unlistedDisplay = resolvePaymentDisplay(decodeId(unlisted.id), evmAdapter);
    expect(unlistedDisplay.registryAsset).toBeUndefined();
    expect(unlistedDisplay.assetRef.decimals).toBe(0);
    expect(unlistedDisplay.contractAddress).toBe(MERCHANT);
  });
});
