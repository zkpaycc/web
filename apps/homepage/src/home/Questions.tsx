import { Prose } from '@zkpay/site/prose';
import { STANDALONE_LINK_CLASSES } from '@zkpay/ui/components/link';
import { readAnswers } from '../content.ts';
import { Section } from './Section.tsx';

const QUESTIONS = [
  'What does it cost?',
  'Can zkpay take or freeze my money?',
  'Is zkpay a payment processor?',
  'Can I take real payments today?',
  'Do I need an account?',
  'Can my AI assistant or agent use it?',
];

export function Questions() {
  return (
    <Section
      title="Common questions"
      lead={
        <a className={STANDALONE_LINK_CLASSES} href="/faq">
          See all questions
        </a>
      }
    >
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {readAnswers(QUESTIONS).map(({ title, opening, text }) => (
          <div key={title} className="rounded-2xl border bg-card p-5 shadow-xs sm:p-6">
            <Prose className="prose-sm" dangerouslySetInnerHTML={{ __html: `${opening}${text}` }} />
          </div>
        ))}
      </div>
    </Section>
  );
}
