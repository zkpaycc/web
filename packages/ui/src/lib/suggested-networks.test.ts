import { NETWORKS } from '@zkpay/registry';
import { describe, expect, it } from 'vitest';
import { suggestedFirst } from './suggested-networks.ts';

const offer = (...ids: readonly string[]) => ids.map((caip2) => ({ caip2 }));

describe('suggestedFirst', () => {
  it('puts Base and its test network in front, and leaves the others in their order', () => {
    const offered = offer(NETWORKS.ETHEREUM, NETWORKS.BASE_SEPOLIA, NETWORKS.SOLANA_MAINNET, NETWORKS.BASE, NETWORKS.SUI_MAINNET);

    expect(suggestedFirst(offered)).toEqual(
      offer(NETWORKS.BASE, NETWORKS.BASE_SEPOLIA, NETWORKS.ETHEREUM, NETWORKS.SOLANA_MAINNET, NETWORKS.SUI_MAINNET),
    );
  });

  it('adds no network that was not offered', () => {
    expect(suggestedFirst(offer(NETWORKS.SUI_MAINNET))).toEqual(offer(NETWORKS.SUI_MAINNET));
    expect(suggestedFirst([])).toEqual([]);
  });
});
