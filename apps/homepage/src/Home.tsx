import { Actions } from './Actions.tsx';
import { Container } from './Container.tsx';
import { Control } from './home/Control.tsx';
import { Coverage } from './home/Coverage.tsx';
import { Hero } from './home/Hero.tsx';
import { MoneyPath } from './home/MoneyPath.tsx';
import { PaymentKinds } from './home/PaymentKinds.tsx';
import { Questions } from './home/Questions.tsx';
import { SectionTitle } from './home/Section.tsx';

export function Home() {
  return (
    <>
      <Hero />
      <MoneyPath />
      <Container className="divide-y">
        <PaymentKinds />
        <Control />
        <Coverage />
        <Questions />
        <section className="flex flex-col gap-8 py-12 sm:py-16 lg:flex-row lg:items-end lg:justify-between lg:py-24">
          <div className="flex max-w-2xl flex-col gap-4">
            <SectionTitle>Try it with test money</SectionTitle>
            <p className="text-lg text-pretty text-muted-foreground">
              Play a customer and a shop in the live demo, or create your first payment with one request. You need no
              account for either.
            </p>
          </div>
          <Actions />
        </section>
      </Container>
    </>
  );
}
