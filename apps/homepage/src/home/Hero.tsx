import { DESCRIPTION } from '@zkpay/site';
import { Actions } from '../parts/Actions.tsx';
import { Container } from '../parts/Container.tsx';
import { ProductShowcase } from './ProductShowcase.tsx';

export function Hero() {
  return (
    <div className="border-b">
      <Container className="flex flex-col items-center gap-8 pt-8 pb-12 sm:gap-10 sm:pt-10 sm:pb-16 lg:pt-11 lg:pb-20">
        <div className="flex max-w-5xl flex-col items-center text-center">
          <h1 className="text-[clamp(2.25rem,5.4vw,4.375rem)]/[1.02] font-semibold tracking-[-0.04em] text-balance max-sm:text-[min(2.25rem,11.5vw)]">
            Get paid in crypto, straight to your own wallet.
          </h1>
          <p className="mt-4 mb-6 max-w-2xl text-base/relaxed text-pretty text-muted-foreground sm:text-lg/relaxed">
            {DESCRIPTION}
          </p>
          <Actions />
        </div>
        <ProductShowcase />
        <p className="text-center text-sm text-muted-foreground">
          Testnets are open today. Mainnet is coming soon.
        </p>
      </Container>
    </div>
  );
}
