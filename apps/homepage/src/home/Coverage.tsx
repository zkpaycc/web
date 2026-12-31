import { STANDALONE_LINK_CLASSES } from '@zkpay/ui/components/link';
import { AssetMark } from '@zkpay/ui/brand/asset-mark';
import { ChainMark } from '@zkpay/ui/brand/chain-mark';
import { countCoins, listMainnets } from '../networks.ts';

const networks = listMainnets();

export function Coverage() {
  return (
    <section className="flex flex-col gap-8 py-14 sm:py-16">
      <div className="flex flex-col gap-x-8 gap-y-2 md:flex-row md:items-baseline md:justify-between">
        <h2 className="text-xl font-semibold tracking-tight">
          {countCoins(networks)} coins on {networks.length} networks
        </h2>
        <p className="text-base text-pretty text-muted-foreground">
          The testnets are open now, with fewer coins. Mainnet is coming soon.{' '}
          <a className={STANDALONE_LINK_CLASSES} href="/networks">
            See which networks are open
          </a>
        </p>
      </div>
      <ul
        role="list"
        className="grid grid-cols-1 divide-y border-y sm:auto-cols-fr sm:grid-flow-col sm:grid-cols-none sm:divide-x sm:divide-y-0"
      >
        {networks.map(({ name, coins }) => (
          <li
            key={name}
            className="flex items-center gap-x-3 gap-y-4 px-2 py-4 sm:flex-col sm:items-start sm:px-5 sm:py-6"
          >
            <ChainMark network={name} className="size-8" />
            <p className="me-auto text-base/tight font-semibold text-balance sm:min-h-[2lh] lg:min-h-0">
              {name}
            </p>{' '}
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
              <span aria-hidden="true" className="flex items-center gap-1 max-sm:hidden">
                {coins.map(({ symbol }) => (
                  <AssetMark key={symbol} symbol={symbol} className="size-5" />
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
