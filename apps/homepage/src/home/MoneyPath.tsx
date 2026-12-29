import { HALF_PATH, HALF_TURN } from '@zkpay/ui/brand/mark';
import { splitUsdc } from '../amounts.ts';
import { Container } from '../Container.tsx';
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
      className="mx-auto w-full max-w-64 fill-foreground [view-timeline:--drawing] sm:max-w-sm lg:max-w-none"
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

const STEPS = [
  {
    title: `Your customer pays ${paid} USDC.`,
    text: 'They send a normal transfer, from their wallet or an exchange, to an address made for this one payment.',
  },
  {
    title: 'Our bot calls the contract',
    text: "and pays the network fee. It can't change where the money goes, and anyone else can make the same call.",
  },
  {
    title: `The contract pays you ${received} USDC,`,
    text: `and zkpay its 0.5% fee of ${fee} USDC, in the same transaction. That is all the contract can do.`,
  },
];

export function MoneyPath() {
  return (
    <section data-theme="dark" className="bg-background pt-32 text-foreground sm:pt-48">
      <Container className="grid grid-cols-1 items-center gap-x-20 gap-y-10 py-12 sm:py-20 lg:grid-cols-[6fr_5fr] lg:py-28">
        <div className="flex flex-col gap-7 lg:gap-10">
          <h2 className="text-3xl/tight font-semibold tracking-[-0.03em] text-balance sm:text-5xl/[1.06] lg:text-6xl/[1.04]">
            Your money never passes through us.
          </h2>
          <ol role="list" className="flex flex-col gap-4 text-base text-pretty text-muted-foreground sm:text-lg lg:gap-6">
            {STEPS.map(({ title, text }) => (
              <li key={title}>
                <strong className="font-semibold text-foreground">{title}</strong> {text}
              </li>
            ))}
          </ol>
        </div>
        <TwoHalves />
      </Container>
    </section>
  );
}
