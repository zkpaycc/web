import { CheckboxField } from '@zkpay/ui/components/checkbox-field';
import { Note } from '../components/Note.tsx';
import { useText } from '../language.tsx';
import type { FasterHistory } from './zkpay-history.ts';

export function HistoryChoice({ history: { isAvailable, apiBaseUrl, turn } }: { readonly history: FasterHistory }) {
  const { explorer: text } = useText();
  const isOn = apiBaseUrl !== null;
  const privacy = isOn ? text.privacyWithZkpay : text.privacy;
  return isAvailable ? (
    <CheckboxField label={text.fasterHistory} hint={privacy} checked={isOn} onCheckedChange={turn} />
  ) : (
    <Note>{privacy}</Note>
  );
}
