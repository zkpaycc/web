import { cn } from 'cn';
import { formatExactDecimal } from '@zkpay/i18n';
import { splitUsdc } from '../amounts.ts';
import { listMainnets } from '../networks.ts';
import { ArrowLink } from './ArrowLink.tsx';
import { ChoiceBar } from './ChoiceBar.tsx';
import { SectionHead } from './SectionHead.tsx';

const COSTS = [
  { figure: '$0', when: 'to start', why: "All you need is a wallet address. You don't have to open an account." },
  { figure: '$0', when: 'per month', why: 'A month without sales costs nothing, and neither does a payment that nobody pays.' },
  {
    figure: '$0',
    when: 'to top up',
    why: "Our bot calls the contract for you and pays the network fee, so you don't have to hold coins for gas.",
  },
  { figure: '0.5%', when: 'of what you get paid', why: 'It comes out of the payment itself. There is never a bill.' },
] as const;

const AMOUNTS = [
  {
    ...splitUsdc(100_000_000n),
    unlessChosen: 'group-not-has-[[value="100"]:checked]/amounts:hidden',
    value: '100',
  },
  {
    ...splitUsdc(1_000_000_000n),
    unlessChosen: 'group-not-has-[[value="1000"]:checked]/amounts:hidden',
    value: '1000',
  },
  {
    ...splitUsdc(10_000_000_000n),
    unlessChosen: 'group-not-has-[[value="10000"]:checked]/amounts:hidden',
    value: '10000',
  },
] as const;

function readUsdcMinimum(networkName: string): string {
  const usdc = listMainnets()
    .find(({ name }) => name === networkName)
    ?.coins.find(({ symbol }) => symbol === 'USDC');
  if (usdc === undefined) throw new Error(`The registry has no USDC on ${networkName}`);
  return formatExactDecimal(usdc.minimum, usdc.decimals);
}

function AmountPicker() {
  return (
    <div className="group/amounts flex flex-col gap-x-10 gap-y-6 border-t bg-muted/45 p-5 contrast-more:bg-card sm:p-8 lg:flex-row lg:items-center lg:justify-between">
      <fieldset role="radiogroup" className="min-w-0">
        <legend className="mb-3 text-sm font-medium text-muted-foreground">When a customer pays, in USDC</legend>
        <ChoiceBar
          name="paid-amount"
          choices={AMOUNTS.map(({ value, paid }) => ({ value, label: paid.replace(/\.00$/, '') }))}
          defaultValue="1000"
        />
      </fieldset>
      {AMOUNTS.map(({ value, paid, fee, received, unlessChosen }) => (
        <p key={value} className={cn('text-muted-foreground lg:text-end', unlessChosen)}>
          <span className="sr-only">When a customer pays {paid} USDC: </span>
          <span className="text-sm font-medium">You get </span>
          <strong className="block text-4xl font-semibold tracking-tight text-foreground tabular-nums sm:text-5xl">
            {received} <span className="text-xl font-medium text-muted-foreground">USDC</span>
          </strong>{' '}
          <span className="mt-1.5 block text-sm">
            in your wallet. The fee is <span className="tabular-nums">{fee}</span> USDC.
          </span>
        </p>
      ))}
    </div>
  );
}

export function Cost() {
  return (
    <section className="py-14 sm:py-20 lg:py-28">
      <SectionHead title="You pay nothing until you get paid.">
        There is no setup fee, no monthly fee and nothing to top up. Creating a payment is free, and our fee comes out of
        the payments that arrive.
      </SectionHead>
      <div className="@container mt-10 overflow-hidden rounded-3xl border bg-card shadow-xs lg:mt-14">
        <dl className="grid grid-cols-1 max-sm:divide-y sm:grid-cols-2 lg:grid-cols-4">
          {COSTS.map(({ figure, when, why }) => (
            <div
              key={when}
              className="group/cost flex flex-col gap-x-4 p-5 last:bg-primary last:text-primary-foreground sm:p-8 sm:not-last:border-e sm:max-lg:nth-2:border-e-0 sm:max-lg:nth-[-n+2]:border-b lg:py-10 max-sm:@3xs:grid max-sm:@3xs:grid-cols-[5.5rem_1fr] max-sm:@3xs:items-baseline"
            >
              <dt className="flex flex-col gap-1 max-sm:@3xs:contents">
                <span className="text-4xl font-semibold tracking-[-0.04em] tabular-nums sm:text-5xl lg:text-6xl">
                  {figure}
                </span>{' '}
                <span className="font-medium">{when}</span>
              </dt>
              <dd className="mt-4 text-sm text-pretty text-muted-foreground group-last/cost:text-primary-foreground max-sm:@3xs:col-start-2 max-sm:@3xs:mt-1">
                {why}
              </dd>
            </div>
          ))}
        </dl>
        <AmountPicker />
      </div>
      <div className="mt-5 flex flex-col gap-x-10 gap-y-2 text-sm text-muted-foreground lg:flex-row lg:items-center lg:justify-between">
        <p className="max-w-2xl text-pretty">
          Our bot waits until a minimum has arrived, from {readUsdcMinimum('Base')} USDC on Base to{' '}
          {readUsdcMinimum('Ethereum')} USDC on Ethereum. You can start the transfer of a smaller amount yourself, and
          then you pay the network fee.
        </p>
        <ArrowLink href="/fees" className="self-start lg:self-auto">
          See who pays which fee
        </ArrowLink>
      </div>
    </section>
  );
}
