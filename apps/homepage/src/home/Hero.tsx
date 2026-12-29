import { DESCRIPTION } from '@zkpay/site';
import { Actions } from '../parts/Actions.tsx';
import { Container } from '../parts/Container.tsx';
import { countCoins, listMainnets } from '../networks.ts';
import { ProductShowcase } from './ProductShowcase.tsx';

const mainnets = listMainnets();

const FACTS = [
  { value: '0.5%', label: 'Flat fee' },
  { value: '$0', label: 'Up front' },
  { value: String(mainnets.length), label: 'Networks' },
  { value: String(countCoins(mainnets)), label: 'Coins' },
];

export function Hero() {
  return (
    <div className="border-b bg-hero-surface">
      <Container className="grid grid-cols-1 items-center gap-x-14 gap-y-12 py-12 sm:py-16 lg:grid-cols-[1.08fr_1fr] lg:py-24">
        <div className="min-w-0">
          <p className="mb-6 inline-flex max-w-full items-center gap-2.5 text-xs font-medium tracking-wide text-muted-foreground">
            <span
              aria-hidden="true"
              className="size-2 shrink-0 rounded-full bg-warning forced-colors:bg-[CanvasText]"
            />
            <span>Testnets are open today. Mainnet is coming soon.</span>
          </p>
          <h1 className="text-4xl/[1.04] font-semibold tracking-[-0.035em] text-balance sm:text-5xl/[1.03] xl:text-[3.75rem]/[1.02]">
            Get paid in crypto, straight to your own wallet.
          </h1>
          <p className="mt-6 mb-8 max-w-xl text-lg text-pretty text-muted-foreground sm:text-xl/relaxed">
            {DESCRIPTION} <span className="font-medium whitespace-nowrap text-foreground">The fee is 0.5%.</span>
          </p>
          <Actions />
          <dl className="mt-10 grid grid-cols-2 gap-x-6 gap-y-5 border-t pt-6 sm:grid-cols-4">
            {FACTS.map(({ value, label }) => (
              <div key={label} className="flex flex-col gap-0.5">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="order-first text-xl font-semibold tracking-tight text-foreground tabular-nums">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        </div>
        <ProductShowcase />
      </Container>
    </div>
  );
}
