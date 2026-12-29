import { DESCRIPTION } from '@zkpay/site';
import { LayersIcon, PercentIcon, ShieldCheckIcon, ZapIcon } from 'lucide-react';
import { Actions } from '../Actions.tsx';
import { Container } from '../Container.tsx';
import { ProductShowcase } from './ProductShowcase.tsx';

const PILLARS = [
  { icon: PercentIcon, label: '0.5% flat fee' },
  { icon: ShieldCheckIcon, label: 'Non-custodial contracts' },
  { icon: LayersIcon, label: 'EVM, Solana and Sui' },
  { icon: ZapIcon, label: 'No account needed' },
] as const;

export function Hero() {
  return (
    <div className="bg-hero-surface">
      <Container className="grid grid-cols-1 items-center gap-x-14 gap-y-12 py-12 sm:py-16 lg:grid-cols-[5fr_6fr] lg:py-24">
        <div className="min-w-0">
          <p className="mb-6 inline-flex max-w-full items-center gap-2.5 rounded-full border bg-card px-3.5 py-1.5 text-xs font-medium text-pretty text-muted-foreground shadow-xs">
            <span
              aria-hidden="true"
              className="size-2 shrink-0 rounded-full bg-warning forced-colors:bg-[CanvasText]"
            />
            Test networks are open. Mainnets open after the contract audits.
          </p>
          <h1 className="text-4xl/[1.04] font-semibold tracking-tight text-balance sm:text-5xl/[1.04] xl:text-[3.5rem]/[1.04]">
            Get paid in crypto, straight to your own wallet.
          </h1>
          <p className="mt-6 mb-8 max-w-xl text-lg text-pretty text-muted-foreground sm:text-xl/relaxed">
            {DESCRIPTION} <span className="font-medium whitespace-nowrap text-foreground">The fee is 0.5%.</span>
          </p>
          <Actions />
          <ul
            role="list"
            className="mt-8 grid grid-cols-1 gap-x-6 gap-y-3 border-t pt-6 text-sm text-muted-foreground sm:grid-cols-2"
          >
            {PILLARS.map(({ icon: Icon, label }) => (
              <li key={label} className="flex items-center gap-2.5">
                <Icon aria-hidden="true" className="size-4 shrink-0 text-primary" />
                <span>{label}</span>
              </li>
            ))}
          </ul>
        </div>
        <ProductShowcase />
      </Container>
    </div>
  );
}
