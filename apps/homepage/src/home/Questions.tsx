import { STANDALONE_LINK_CLASSES } from '@zkpay/ui/components/link';
import { readAnswers } from '../content.ts';
import { Answers } from '../parts/Answers.tsx';
import { SideBySide } from '../parts/SideBySide.tsx';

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
    <SideBySide
      title="Common questions"
      aside={
        <a className={STANDALONE_LINK_CLASSES} href="/faq">
          See all questions
        </a>
      }
    >
      <Answers entries={readAnswers(QUESTIONS)} />
    </SideBySide>
  );
}
