import { buttonVariants } from '@zkpay/ui/components/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { Container } from './Container.tsx';
import { CREATE_PAYMENT_URL, DOCS_URL } from './links.ts';

export function Demo() {
  return (
    <Container className="py-10 sm:py-14 lg:py-20">
      <div className="mx-auto flex max-w-4xl flex-col gap-6">
        <div className="flex flex-col gap-3">
          <p className="inline-flex w-fit items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
            <span aria-hidden="true" className="size-2 rounded-full bg-warning" />
            Testnets only. No real money moves here.
          </p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Live checkout demo</h1>
          <p className="max-w-2xl text-base text-pretty text-muted-foreground">
            Experience both one-time checkout with Fast Return and reusable payment channels end to end using real
            testnet payments. Nothing connects to the network until you click a button.
          </p>
        </div>

        <div id="live-demo">
          <span id="channel" className="sr-only" />
          <noscript>
            <Card>
              <CardHeader>
                <CardTitle>Interactive demo</CardTitle>
                <CardDescription>
                  Enable JavaScript to launch the interactive store and payment channel sandbox in your browser.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-3">
                <a href={CREATE_PAYMENT_URL} className={buttonVariants()}>
                  Create a test payment
                </a>
                <a href={`${DOCS_URL}/integrations`} className={buttonVariants({ variant: 'outline' })}>
                  Read integration guides
                </a>
              </CardContent>
            </Card>
          </noscript>
        </div>
      </div>
    </Container>
  );
}
