import { computeEip155Fee } from '@zkpay/sdk/evm/sweep';
import { DOCS_URL, EXPLORER_URL } from './links.ts';
import { listMainnets } from './networks.ts';
import { ArrowLink } from './parts/ArrowLink.tsx';
import { Cards, type TitledText } from './parts/Cards.tsx';
import { Container } from './parts/Container.tsx';
import { CostCard } from './parts/CostCard.tsx';
import { MutedBand } from './parts/MutedBand.tsx';
import { PageHead } from './parts/PageHead.tsx';
import { Points } from './parts/Points.tsx';
import { Section } from './parts/Section.tsx';
import { SideBySide } from './parts/SideBySide.tsx';
import { TryIt } from './parts/TryIt.tsx';

const UNEVEN_AMOUNT = 201n;
const rounded = computeEip155Fee(UNEVEN_AMOUNT);

const MAINNET_NAMES = new Intl.ListFormat('en-GB').format(listMainnets().map(({ name }) => name));

const WHO_PAYS: readonly TitledText[] = [
  {
    title: 'You pay the 0.5%',
    text: <p>Our fee comes out of the payment. The contract sends it to zkpay in the same transaction that pays you.</p>,
  },
  {
    title: 'Our bot pays to call the contract',
    text: <p>Once a minimum has arrived, our bot pays the network fee of the transaction that pays you. Your wallet needs no coins for it.</p>,
  },
  {
    title: 'Your customer pays for their transfer',
    text: <p>Your customer pays the network fee of their own transfer, as with any other. An exchange may add a fee for the withdrawal.</p>,
  },
];

const DETAILS: readonly TitledText[] = [
  {
    title: 'When you start the transfer yourself',
    text: (
      <p>
        You can start the transfer in <a href={EXPLORER_URL}>the explorer</a> or from{' '}
        <a href={`${DOCS_URL}/recovery`}>the command line</a>, for example when an amount is below{' '}
        <a href="/networks">what our bot waits for</a>. Then you pay the network fee. The 0.5% stays the same, because it
        is part of the contract.
      </p>
    ),
  },
  {
    title: 'The first payment to an address on Solana',
    text: (
      <p>
        Whoever sends the first USDC or USDT to an address there also opens an account for that coin, which costs about
        0.00075 SOL. If an exchange can&apos;t do that, the withdrawal fails and your customer keeps the money.
      </p>
    ),
  },
  {
    title: 'How the fee is rounded',
    text: (
      <p>
        The fee is rounded up to the smallest unit of the coin. 0.5% of {String(UNEVEN_AMOUNT)} units is {Number(UNEVEN_AMOUNT) / 200}, so
        the fee is {String(rounded.fee)} units and you get {String(rounded.merchant)}.
      </p>
    ),
  },
  {
    title: 'When there is no fee',
    text: (
      <p>
        If the contract can&apos;t pay you, for example because a coin has been paused by the company behind it, it takes
        no fee either. The money stays at its payment address and can be forwarded later.
      </p>
    ),
  },
];

export function Fees() {
  return (
    <>
      <PageHead
        title="0.5% when you get paid."
        lead={<p>One fee, the same for every amount on {MAINNET_NAMES}.</p>}
      />
      <Container className="py-14 sm:py-20 lg:py-28">
        <CostCard>
          <ArrowLink href="/networks" className="self-start lg:self-auto">
            See every minimum
          </ArrowLink>
        </CostCard>
      </Container>
      <MutedBand>
        <Section title="Who pays what">
          <Cards cards={WHO_PAYS} columns={3} titleTag="h3" />
        </Section>
      </MutedBand>
      <Container>
        <SideBySide title="Good to know">
          <Points points={DETAILS} />
        </SideBySide>
      </Container>
      <TryIt />
    </>
  );
}
