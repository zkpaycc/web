import { readPage, readSection, type Entry } from './content.ts';
import { Cards, type TitledText } from './parts/Cards.tsx';
import { Container } from './parts/Container.tsx';
import { MutedBand } from './parts/MutedBand.tsx';
import { PageHead } from './parts/PageHead.tsx';
import { Points } from './parts/Points.tsx';
import { Section } from './parts/Section.tsx';
import { SideBySide } from './parts/SideBySide.tsx';
import { Text } from './parts/Text.tsx';

const { title, lead } = readPage('security');
const unchangeable = readSection('security', 'What nobody can change');
const known = readSection('security', 'What you should know');
const check = readSection('security', 'Check it yourself');
const report = readSection('security', 'Report a problem');
const rules = readSection('security', 'Rules for research');

function toTexts(entries: readonly Entry[]): TitledText[] {
  return entries.map((entry) => ({ title: entry.title, text: entry.html }));
}

export function Security() {
  return (
    <>
      <PageHead title={title} lead={lead} />
      <Container>
        <Section title={unchangeable.title}>
          <Cards cards={toTexts(unchangeable.entries)} columns={2} titleTag="h3" />
        </Section>
      </Container>
      <MutedBand>
        <SideBySide title={known.title}>
          <Points points={toTexts(known.entries)} />
        </SideBySide>
      </MutedBand>
      <Container className="divide-y">
        <SideBySide title={check.title}>
          <Text of={check.html} />
        </SideBySide>
        <Section title={report.title} lead={<Text of={report.html} className="prose-p:text-lg" />}>
          <Cards cards={toTexts(report.entries)} columns={3} titleTag="h3" />
        </Section>
        <SideBySide title={rules.title}>
          <Points points={toTexts(rules.entries)} />
        </SideBySide>
      </Container>
    </>
  );
}
