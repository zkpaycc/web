import { Actions } from './Actions.tsx';
import { Container } from './Container.tsx';
import { Control } from './home/Control.tsx';
import { Coverage } from './home/Coverage.tsx';
import { Hero } from './home/Hero.tsx';
import { Integration } from './home/Integration.tsx';
import { MoneyPath } from './home/MoneyPath.tsx';
import { Questions } from './home/Questions.tsx';
import { Recovery } from './home/Recovery.tsx';
import { Section } from './home/Section.tsx';

export function Home() {
  return (
    <>
      <Hero />
      <MoneyPath />
      <Container className="divide-y">
        <Integration />
        <Control />
        <Coverage />
        <Recovery />
        <Questions />
        <Section title="Try it with test money" lead="It takes no account, and nothing you do on a test network costs anything.">
          <Actions />
        </Section>
      </Container>
    </>
  );
}
