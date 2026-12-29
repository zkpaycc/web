import { buttonVariants } from '@zkpay/ui/components/button';
import { readPage, readSection, readSections } from './content.ts';
import { Cards } from './parts/Cards.tsx';
import { Container } from './parts/Container.tsx';
import { PageHead } from './parts/PageHead.tsx';
import { SideBySide } from './parts/SideBySide.tsx';
import { Text } from './parts/Text.tsx';

const { title, lead } = readPage('support');
const addresses = readSection('support', 'Our real addresses');
const topics = readSections('support').filter((section) => section.title !== addresses.title);

export function Support() {
  return (
    <>
      <PageHead title={title} lead={lead}>
        <a href="mailto:support@zkpay.cc" className={buttonVariants({ size: 'lg' })}>
          Write to us
        </a>
        <a href="/faq" className={buttonVariants({ variant: 'outline', size: 'lg' })}>
          Read the answers
        </a>
      </PageHead>
      <Container className="divide-y">
        <div className="py-14 sm:py-20 lg:py-28">
          <Cards cards={topics.map((topic) => ({ title: topic.title, text: topic.html }))} columns={2} titleTag="h2" />
        </div>
        <SideBySide title={addresses.title}>
          <Text of={addresses.html} />
        </SideBySide>
      </Container>
    </>
  );
}
