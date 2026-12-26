import { DESCRIPTION } from '@zkpay/site';
import { Actions } from '../Actions.tsx';
import { Container } from '../Container.tsx';
import { WaysToCreate } from './WaysToCreate.tsx';

export function Hero() {
  return (
    <Container className="grid grid-cols-1 items-center gap-x-16 gap-y-12 py-12 sm:py-16 lg:grid-cols-[5fr_6fr] lg:py-24">
      <div>
        <h1 className="text-4xl/[1.05] font-semibold tracking-tight text-balance sm:text-5xl/[1.05] xl:text-6xl/[1.05]">
          Get paid in crypto, straight to your own wallet.
        </h1>
        <p className="mt-6 mb-8 text-lg text-pretty text-muted-foreground sm:text-xl/relaxed">
          {DESCRIPTION} <span className="whitespace-nowrap">The fee is 0.5%.</span>
        </p>
        <Actions />
        <p className="mt-6 flex items-baseline gap-2.5 text-sm text-pretty text-muted-foreground">
          <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-warning forced-colors:bg-[CanvasText]" />
          Test networks are open. Mainnets open after the contract audits.
        </p>
      </div>
      <WaysToCreate />
    </Container>
  );
}
