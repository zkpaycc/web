import { Alert, AlertDescription, type AlertVariant } from '@zkpay/ui/components/alert';
import { useSpoken } from '@zkpay/ui/components/ui-provider';
import type { LucideIcon } from 'lucide-react';

interface SpokenNoteProps {
  readonly variant: AlertVariant;
  readonly Icon: LucideIcon;
  readonly isSpinning?: boolean;
  readonly lines: readonly string[];
}

export function SpokenNote({ variant, Icon, isSpinning = false, lines }: SpokenNoteProps) {
  useSpoken(lines.join(' '));
  return (
    <Alert variant={variant}>
      <Icon aria-hidden="true" className={isSpinning ? 'motion-safe:animate-spin' : undefined} />
      <AlertDescription>
        {lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </AlertDescription>
    </Alert>
  );
}
