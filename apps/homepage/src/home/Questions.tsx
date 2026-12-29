import { headingId } from '@zkpay/site';
import { Prose } from '@zkpay/site/prose';
import { Disclosure } from '@zkpay/ui/components/disclosure';
import { STANDALONE_LINK_CLASSES } from '@zkpay/ui/components/link';
import { readAnswers } from '../content.ts';

const QUESTIONS = [
  'Can I take real payments today?',
  'Do I need an account?',
  'What do my customers need?',
  'How long does it take?',
  'What if a customer sends too little, too much or too late?',
  'Can zkpay take or freeze my money?',
  'Is zkpay a payment processor?',
  'Can my AI assistant or agent use it?',
];

export function Questions() {
  return (
    <section className="grid grid-cols-1 gap-x-16 gap-y-8 py-14 sm:py-20 lg:grid-cols-12 lg:py-28">
      <div className="lg:col-span-4">
        <h2 className="text-3xl/tight font-semibold tracking-[-0.03em] text-balance sm:text-4xl/tight">
          Common questions
        </h2>
        <p className="mt-4">
          <a className={STANDALONE_LINK_CLASSES} href="/faq">
            See all questions
          </a>
        </p>
      </div>
      <div className="divide-y border-y lg:col-span-8">
        {readAnswers(QUESTIONS).map(({ title, lead, text }) => (
          <Disclosure
            key={title}
            id={headingId(title)}
            className="scroll-mt-24 py-1.5"
            title={<h3 className="py-1 text-base font-medium text-pretty sm:text-lg">{title}</h3>}
          >
            <Prose
              className="max-w-2xl pb-2 text-muted-foreground"
              dangerouslySetInnerHTML={{ __html: `${lead}${text}` }}
            />
          </Disclosure>
        ))}
      </div>
    </section>
  );
}
