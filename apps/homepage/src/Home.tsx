import { Actions } from './Actions.tsx';
import { Container } from './Container.tsx';
import { Cost } from './home/Cost.tsx';
import { Coverage } from './home/Coverage.tsx';
import { Hero } from './home/Hero.tsx';
import { MoneyPath } from './home/MoneyPath.tsx';
import { Questions } from './home/Questions.tsx';
import { Trust } from './home/Trust.tsx';
import { WaysToGetPaid } from './home/WaysToGetPaid.tsx';

export function Home() {
  return (
    <>
      <Hero />
      <Container>
        <Coverage />
      </Container>
      <MoneyPath />
      <Container>
        <Cost />
      </Container>
      <div className="border-y bg-muted/35 contrast-more:bg-background">
        <Container>
          <WaysToGetPaid />
        </Container>
      </div>
      <Container className="divide-y">
        <Trust />
        <Questions />
      </Container>
      <Container className="py-12 sm:py-16 lg:py-20">
        <section
          data-theme="dark"
          className="rounded-3xl border bg-background bg-dark-band px-6 py-12 text-foreground shadow-xl sm:px-12 sm:py-16"
        >
          <div className="mx-auto flex max-w-2xl flex-col items-start gap-5 sm:items-center sm:text-center">
            <h2 className="text-3xl/tight font-semibold tracking-tight text-balance sm:text-4xl/tight">
              Try it with test money
            </h2>
            <p className="text-base text-pretty text-muted-foreground sm:text-lg">
              Play a customer and a shop in the live demo, or create your first payment with one request. You need no
              account for either.
            </p>
            <div className="pt-2">
              <Actions />
            </div>
          </div>
        </section>
      </Container>
    </>
  );
}
