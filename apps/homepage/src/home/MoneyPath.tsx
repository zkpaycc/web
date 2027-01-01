import { HALF_PATH, HALF_TURN } from '@zkpay/ui/brand/mark';
import { splitUsdc } from '../amounts.ts';
import { Container } from '../parts/Container.tsx';
import { EXAMPLE_REQUEST } from '../example-payment.ts';

const { paid, fee, received } = splitUsdc(BigInt(EXAMPLE_REQUEST.amount));

/** Architectural split-tally settlement diagram depicting the single atomic contract split. */
function SettlementFlow() {
  return (
    <svg
      viewBox="0 0 380 390"
      role="img"
      aria-label={`Your customer pays ${paid} USDC, the contract splits it in one transaction into ${received} USDC to your wallet and ${fee} USDC fee.`}
      className="mx-auto w-full max-w-[26rem] [view-timeline:--drawing]"
    >
      <g className="stroke-border" strokeWidth="1.25">
        <rect x="44" y="16" width="292" height="74" rx="14" className="fill-card" />
        <rect x="52" y="140" width="276" height="96" rx="14" className="fill-card" />
        <rect x="20" y="294" width="212" height="78" rx="14" className="fill-card" />
        <rect x="246" y="294" width="114" height="78" rx="14" className="fill-card" />
      </g>

      <g className="fill-none stroke-border" strokeWidth="1.5">
        <path d="M190 90 V140" />
        <path d="M190 236 V264 Q190 272 182 272 H134 Q126 272 126 280 V294" />
        <path d="M190 236 V264 Q190 272 198 272 H295 Q303 272 303 280 V294" />
      </g>

      <g className="fill-none stroke-primary" strokeWidth="2" strokeLinecap="round">
        <path d="M190 90 V140" pathLength="1" className="drawn-by-scrolling" />
        <path d="M190 236 V264 Q190 272 182 272 H134 Q126 272 126 280 V294" pathLength="1" className="drawn-by-scrolling" />
      </g>

      <g transform="translate(174 156)">
        <path d={HALF_PATH} className="fill-foreground" />
        <path d={HALF_PATH} transform={HALF_TURN} className="fill-primary" />
      </g>

      <text x="190" y="42" textAnchor="middle" className="fill-muted-foreground text-[13px] font-medium">
        Your customer pays
      </text>
      <text x="190" y="72" textAnchor="middle" className="fill-foreground text-[24px] font-semibold tabular-nums">
        {paid} USDC
      </text>

      <text x="190" y="207" textAnchor="middle" className="fill-foreground text-[14px] font-semibold">
        Immutable zkpay contract
      </text>
      <text x="190" y="224" textAnchor="middle" className="fill-muted-foreground text-[12px]">
        No owner, no admin, no pause
      </text>

      <text x="126" y="322" textAnchor="middle" className="fill-muted-foreground text-[13px] font-medium">
        Your wallet
      </text>
      <text x="126" y="352" textAnchor="middle" className="fill-success text-[22px] font-semibold tabular-nums">
        {received} USDC
      </text>

      <text x="303" y="322" textAnchor="middle" className="fill-muted-foreground text-[13px] font-medium">
        0.5% fee
      </text>
      <text x="303" y="352" textAnchor="middle" className="fill-foreground text-[20px] font-semibold tabular-nums">
        {fee}
      </text>
    </svg>
  );
}

const STEP_CLASSES =
  'relative border-t border-border/70 py-5 ps-12 first:border-t-0 [counter-increment:step] before:absolute before:inset-s-0 before:top-5 before:flex before:size-7 before:items-center before:justify-center before:rounded-full before:border before:border-primary/40 before:bg-primary/10 before:text-sm before:font-semibold before:text-primary before:tabular-nums before:content-[counter(step)]';

export function MoneyPath() {
  return (
    <section data-theme="dark" className="border-b bg-background bg-dark-band text-foreground">
      <Container className="grid grid-cols-1 items-center gap-x-16 gap-y-12 py-16 sm:py-20 lg:grid-cols-[7fr_5fr] lg:py-28">
        <div>
          <h2 className="text-3xl/tight font-semibold tracking-[-0.03em] text-balance sm:text-4xl/tight lg:text-5xl/[1.06]">
            Your money never passes through us.
          </h2>
          <ol role="list" className="mt-8 flex flex-col text-base/relaxed text-pretty text-muted-foreground [counter-reset:step]">
            <li className={STEP_CLASSES}>
              <strong className="font-semibold text-foreground">Your customer pays {paid} USDC.</strong> They send a
              normal transfer, from their wallet or an exchange, to an address made for this one payment.
            </li>
            <li className={STEP_CLASSES}>
              <strong className="font-semibold text-foreground">Our bot calls the contract</strong> and pays the network
              fee. It can&apos;t change where the money goes, and anyone else can make the same call.
            </li>
            <li className={STEP_CLASSES}>
              <strong className="font-semibold text-foreground">The contract pays you {received} USDC</strong> and
              takes our 0.5% fee of {fee} USDC in the same transaction. It can&apos;t do anything else with your money.
            </li>
          </ol>
        </div>
        <div className="rounded-3xl border bg-card/55 p-6 shadow-stage contrast-more:bg-card sm:p-8">
          <SettlementFlow />
        </div>
      </Container>
    </section>
  );
}
