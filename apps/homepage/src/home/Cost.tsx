import { ArrowLink } from '../parts/ArrowLink.tsx';
import { CostCard } from '../parts/CostCard.tsx';
import { Section } from '../parts/Section.tsx';

export function Cost() {
  return (
    <Section
      title="You pay nothing until you get paid."
      lead="There is no setup fee, no monthly fee and nothing to top up. Creating a payment is free, and our fee comes out of the payments that arrive."
    >
      <CostCard>
        <ArrowLink href="/fees" className="self-start lg:self-auto">
          See who pays which fee
        </ArrowLink>
      </CostCard>
    </Section>
  );
}
