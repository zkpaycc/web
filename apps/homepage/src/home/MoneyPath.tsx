import { HALF_PATH, HALF_TURN } from '@zkpay/ui/brand/mark';
import { splitUsdc } from '../amounts.ts';
import { Container } from '../parts/Container.tsx';
import { EXAMPLE_REQUEST } from '../example-payment.ts';

const { paid, fee, received } = splitUsdc(BigInt(EXAMPLE_REQUEST.amount));

const AMOUNT_CLASSES = 'text-[33px] font-bold tracking-tight';

/**
 * The logo as a diagram: the customer on one side, the merchant on the other, and an open path between them.
 * It is ten times as large, because browsers space letters for tiny text when a font is one unit high.
 */
function TwoHalves() {
  return (
    <svg
      viewBox="0 0 320 320"
      role="img"
      aria-label={`Your customer pays ${paid} USDC and you get ${received} USDC.`}
      className="mx-auto w-full max-w-[30rem] fill-foreground [view-timeline:--drawing]"
    >
      <g transform="scale(10)">
        <path d={HALF_PATH} />
        <path d={HALF_PATH} transform={HALF_TURN} />
        <path
          d="M0 8h22.67L9.33 24H32"
          pathLength="1"
          className="drawn-by-scrolling fill-none stroke-primary stroke-[0.4px]"
        />
      </g>
      <g className="fill-background text-[13.5px] font-semibold">
        <text x="17" y="129">
          Your customer pays
        </text>
        <text x="16" y="163" className={AMOUNT_CLASSES}>
          {paid}
        </text>
      </g>
      <g textAnchor="end" className="fill-background text-[13.5px] font-semibold">
        <text x="303" y="171">
          You get
        </text>
        <text x="304" y="205" className={AMOUNT_CLASSES}>
          {received}
        </text>
      </g>
    </svg>
  );
}

const STEP_CLASSES =
  'relative border-t border-border/70 py-5 ps-12 first:border-t-0 [counter-increment:step] before:absolute before:inset-s-0 before:top-5 before:flex before:size-7 before:items-center before:justify-center before:rounded-full before:border before:border-border/80 before:bg-background/60 before:font-mono before:text-xs before:font-medium before:text-foreground before:content-[counter(step,decimal-leading-zero)]';

export function MoneyPath() {
  return (
    <section data-theme="dark" className="border-b bg-background bg-dark-band text-foreground">
      <Container className="grid grid-cols-1 items-center gap-x-16 gap-y-12 py-16 sm:py-20 lg:grid-cols-[7fr_5fr] lg:py-28">
        <div>
          <h2 className="text-3xl/tight font-semibold tracking-[-0.03em] text-balance sm:text-4xl/tight lg:text-5xl/[1.06]">
            Your money never passes through us.
          </h2>
          <ol role="list" className="mt-8 flex flex-col text-pretty text-muted-foreground [counter-reset:step]">
            <li className={STEP_CLASSES}>
              <strong className="font-semibold text-foreground">Your customer pays {paid} USDC.</strong> They send a
              normal transfer, from their wallet or an exchange, to an address made for this one payment.
            </li>
            <li className={STEP_CLASSES}>
              <strong className="font-semibold text-foreground">Our bot calls the contract</strong> and pays the network
              fee. It can&apos;t change where the money goes, and anyone else can make the same call.
            </li>
            <li className={STEP_CLASSES}>
              <strong className="font-semibold text-foreground">The contract pays you {received} USDC,</strong> and
              zkpay its 0.5% fee of {fee} USDC, in the same transaction. That is all the contract can do.
            </li>
          </ol>
        </div>
        <div className="rounded-3xl border bg-card/55 p-6 shadow-lg contrast-more:bg-card sm:p-8">
          <TwoHalves />
        </div>
      </Container>
    </section>
  );
}
