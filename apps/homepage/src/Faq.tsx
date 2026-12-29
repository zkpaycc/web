import { readPage, readSections } from './content.ts';
import { Answers } from './parts/Answers.tsx';
import { Container } from './parts/Container.tsx';
import { PageHead } from './parts/PageHead.tsx';
import { SideBySide } from './parts/SideBySide.tsx';
import { TryIt } from './parts/TryIt.tsx';

const { title, lead } = readPage('faq');

export function Faq() {
  return (
    <>
      <PageHead title={title} lead={lead} />
      <Container className="divide-y">
        {readSections('faq').map((section) => (
          <SideBySide key={section.title} title={section.title}>
            <Answers entries={section.entries} />
          </SideBySide>
        ))}
      </Container>
      <TryIt />
    </>
  );
}
