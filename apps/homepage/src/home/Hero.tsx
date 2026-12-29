import { DESCRIPTION } from '@zkpay/site';
import { Actions } from '../Actions.tsx';
import { Container } from '../Container.tsx';
import { CHECKOUT_URL } from '../example-payment.ts';
import { CheckoutPicture } from './CheckoutPicture.tsx';

/** The checkout stands half on this section and half on the dark one that has to follow it. */
export function Hero() {
  return (
    <Container className="relative z-10 -mb-32 flex flex-col gap-10 pt-12 sm:-mb-48 sm:pt-16 lg:gap-14 lg:pt-20">
      <div className="flex flex-col gap-6 lg:gap-8">
        <h1 className="max-w-4xl text-4xl/[1.05] font-semibold tracking-[-0.04em] text-balance sm:text-6xl/[1.02] lg:text-7xl/none">
          Get paid in crypto, straight to your own wallet.
        </h1>
        <div className="flex flex-col gap-x-12 gap-y-7 lg:flex-row lg:items-end lg:justify-between">
          <p className="max-w-2xl text-lg text-pretty text-muted-foreground sm:text-xl/relaxed">
            {DESCRIPTION} <span className="font-medium whitespace-nowrap text-foreground">The fee is 0.5%.</span>
          </p>
          <div className="flex shrink-0 flex-col gap-3">
            <Actions />
            <p className="text-sm text-muted-foreground">Testnets are open today. Mainnet is coming soon.</p>
          </div>
        </div>
      </div>
      <a href={CHECKOUT_URL} className="group rounded-2xl">
        <CheckoutPicture />
      </a>
    </Container>
  );
}
