import { CheckboxField } from '@zkpay/ui/components/checkbox-field';
import { useText } from '../language.tsx';
import type { FasterHistory } from './zkpay-history.ts';

export function HistoryChoice({ history: { isAvailable, isOn, turn } }: { readonly history: FasterHistory }) {
  const { explorer: text } = useText();
  const privacy = isOn ? text.privacyWithZkpay : text.privacy;
  return isAvailable ? (
    <CheckboxField label={text.fasterHistory} hint={privacy} checked={isOn} onCheckedChange={turn} />
  ) : (
    <p className="text-sm text-pretty text-muted-foreground">{privacy}</p>
  );
}
