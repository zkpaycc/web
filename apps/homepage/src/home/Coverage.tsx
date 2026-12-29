import { STANDALONE_LINK_CLASSES } from '@zkpay/ui/components/link';
import { AssetMark } from '@zkpay/ui/brand/asset-mark';
import { ChainMark } from '@zkpay/ui/brand/chain-mark';
import { countCoins, listMainnets } from '../networks.ts';

const networks = listMainnets();

export function Coverage() {
  return (
    <section className="flex flex-col gap-8 py-12 sm:py-14">
      <div className="flex flex-col gap-x-8 gap-y-2 md:flex-row md:items-baseline md:justify-between">
        <h2 className="text-xl font-semibold tracking-tight">
          {countCoins(networks)} coins on {networks.length} networks
        </h2>
        <p className="text-sm text-pretty text-muted-foreground">
          The testnets are open now, with fewer coins. Mainnet is coming soon.{' '}
          <a className={STANDALONE_LINK_CLASSES} href="/networks">
            See which networks are open
          </a>
        </p>
      </div>
      <ul
        role="list"
        className="grid grid-cols-1 divide-y rounded-2xl border bg-card shadow-xs sm:auto-cols-fr sm:grid-flow-col sm:grid-cols-none sm:divide-x sm:divide-y-0"
      >
        {networks.map(({ name, coins }) => (
          <li
            key={name}
            className="flex items-center gap-x-3 gap-y-4 px-5 py-3.5 sm:flex-col sm:items-start sm:px-4 sm:py-5 lg:p-6"
          >
            <ChainMark network={name} className="size-7 sm:size-9" />
            <p className="me-auto text-sm font-semibold text-balance sm:min-h-[2lh] sm:text-base/tight lg:min-h-0">
              {name}
            </p>{' '}
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
              <span aria-hidden="true" className="flex -space-x-1.5 max-sm:hidden">
                {coins.map(({ symbol }) => (
                  <AssetMark key={symbol} symbol={symbol} className="size-5 rounded-full ring-2 ring-card" />
                ))}
              </span>
              <span>{coins.map(({ symbol }) => symbol).join(', ')}</span>
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
