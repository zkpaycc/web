import type { ReactElement } from 'react';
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

export function Questions(): ReactElement {
  return (
    <Section title="Common questions" lead={<a href="/faq">See all questions</a>}>
      <div className="home-questions">
        {readAnswers(QUESTIONS).map(({ title, html }) => (
          <div key={title} dangerouslySetInnerHTML={{ __html: html }} />
        ))}
      </div>
    </Section>
  );
}
