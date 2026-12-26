import type { ReactNode } from 'react';
import { AssetMark } from '@zkpay/ui/brand/asset-mark';
import { ChainMark } from '@zkpay/ui/brand/chain-mark';

/** The mark stands beside the first line, also when the name needs two. */
function Marked({ mark, children }: { readonly mark: ReactNode; readonly children: ReactNode }) {
  return (
    <span className="inline-flex gap-2">
      <span className="flex h-lh items-center">{mark}</span>
      {children}
    </span>
  );
}

export function NetworkName({ children }: { readonly children: string }) {
  return <Marked mark={<ChainMark network={children} />}>{children}</Marked>;
}

export function CoinName({ children }: { readonly children: string }) {
  return <Marked mark={<AssetMark symbol={children} />}>{children}</Marked>;
}
