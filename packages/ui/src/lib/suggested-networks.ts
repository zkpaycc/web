import { NETWORKS } from '@zkpay/registry';

const SUGGESTED: readonly string[] = [NETWORKS.BASE, NETWORKS.BASE_SEPOLIA];

export function suggestedFirst<Offer extends { readonly caip2: string }>(networks: readonly Offer[]): readonly Offer[] {
  const suggested = SUGGESTED.flatMap((caip2) => networks.filter((network) => network.caip2 === caip2));
  return [...new Set([...suggested, ...networks])];
}
