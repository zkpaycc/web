import { Prose } from '@zkpay/site/prose';
import { Disclosure } from '@zkpay/ui/components/disclosure';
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
      <div className="divide-y border-y">
        {readAnswers(QUESTIONS).map(({ title, lead, text }) => (
          <Disclosure key={title} className="py-2" title={<h3 className="text-lg font-semibold">{title}</h3>}>
            <Prose className="max-w-3xl" dangerouslySetInnerHTML={{ __html: lead + text }} />
          </Disclosure>
        ))}
      </div>
    </Section>
  );
}
