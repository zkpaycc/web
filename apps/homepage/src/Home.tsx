import { Cost } from './home/Cost.tsx';
import { Coverage } from './home/Coverage.tsx';
import { Hero } from './home/Hero.tsx';
import { MoneyPath } from './home/MoneyPath.tsx';
import { Questions } from './home/Questions.tsx';
import { Trust } from './home/Trust.tsx';
import { WaysToGetPaid } from './home/WaysToGetPaid.tsx';
import { Container } from './parts/Container.tsx';
import { MutedBand } from './parts/MutedBand.tsx';
import { TryIt } from './parts/TryIt.tsx';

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
      <MutedBand>
        <WaysToGetPaid />
      </MutedBand>
      <Container className="divide-y">
        <Trust />
        <Questions />
      </Container>
      <TryIt />
    </>
  );
}
