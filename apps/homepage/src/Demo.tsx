import { buttonVariants } from '@zkpay/ui/components/button';
import { CREATE_PAYMENT_URL, DOCS_URL } from './links.ts';
import { Container } from './parts/Container.tsx';
import { PageHead } from './parts/PageHead.tsx';

export function Demo() {
  return (
    <>
      <PageHead
        title="Try a payment from both sides"
        lead={
          <p>
            Buy something in a small test shop, pay with test coins, and watch what the shop sees at the same time.
            Everything runs on testnets, so no real money moves.
          </p>
        }
      />
      <Container className="py-10 sm:py-14 lg:py-16">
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
    </>
  );
}
