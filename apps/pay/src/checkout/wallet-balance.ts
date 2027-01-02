import type { Deposit } from '@zkpay/core';
import { PAY_ADAPTERS, type PaymentDisplay } from '../registry.ts';
import { getRpcUrlsForNetwork, type RpcOverrides } from '../rpc.ts';

export interface WalletBalances {
  readonly token?: bigint | undefined;
  readonly native?: bigint | undefined;
}

export async function readWalletBalances(
  display: Pick<PaymentDisplay, 'caip2' | 'assetRef'>,
  walletAddress: string,
  overrides: RpcOverrides | undefined,
  fetchFn: typeof fetch,
): Promise<WalletBalances | undefined> {
  try {
    const urls = getRpcUrlsForNetwork(display.caip2, overrides);
    if (urls.length === 0) return undefined;
    const family = display.caip2.split(':')[0] ?? '';
    const adapter = PAY_ADAPTERS.getByFamily(family);
    if (adapter === undefined) return undefined;
    const walletDeposit: Deposit = {
      family: adapter.family,
      scheme: adapter.schemes[0] ?? 1,
      address: walletAddress,
      raw: adapter.parseAddress(walletAddress),
      extras: {},
    };
    const reader = adapter.createReader(urls, { fetch: fetchFn });
    const nativeAsset = { caip19: `${display.caip2}/native`, raw: null, decimals: adapter.nativeDecimals };
    const assets = display.assetRef.raw === null ? [display.assetRef] : [nativeAsset, display.assetRef];
    const balances = await adapter.readBalances(walletDeposit, assets, reader);
    const native = balances[0]?.amount;
    const token = display.assetRef.raw === null ? native : balances[1]?.amount;
    return { native, token };
  } catch {
    return undefined;
  }
}
