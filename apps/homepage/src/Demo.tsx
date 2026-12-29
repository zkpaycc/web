import { buttonVariants } from '@zkpay/ui/components/button';
import { Container } from './Container.tsx';
import { CREATE_PAYMENT_URL, DOCS_URL } from './links.ts';

export function Demo() {
  return (
    <Container className="flex flex-col gap-10 py-10 sm:py-14 lg:py-20">
      <div className="flex max-w-3xl flex-col gap-3">
        <h1 className="text-4xl/[1.05] font-semibold tracking-[-0.035em] text-balance sm:text-5xl/[1.05]">
          Try a payment from both sides
        </h1>
        <p className="text-lg text-pretty text-muted-foreground">
          Buy something in a small test shop, pay with test coins, and watch what the shop sees at the same time.
          Everything runs on testnets, so no real money moves.
        </p>
      </div>
      <div id="channel" className="scroll-mt-24">
        {/* Room for the demo, so the footer hardly moves when the script has loaded. */}
        <div id="live-demo" className="min-h-192 noscript:min-h-0">
          <noscript>
            <div className="flex flex-col items-start gap-4">
              <p>The demo needs JavaScript. You can also create a test payment, or read how it works.</p>
              <div className="flex flex-wrap gap-3">
                <a href={CREATE_PAYMENT_URL} className={buttonVariants()}>
                  Create a test payment
                </a>
                <a href={`${DOCS_URL}/integrations`} className={buttonVariants({ variant: 'outline' })}>
                  Read the guides
                </a>
              </div>
            </div>
          </noscript>
        </div>
      </div>
    </Container>
  );
}
