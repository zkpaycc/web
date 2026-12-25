import { Alert, AlertDescription, type AlertVariant } from '@zkpay/ui/components/alert';
import { useSpoken } from '@zkpay/ui/components/ui-provider';
import type { LucideIcon } from 'lucide-react';

interface SpokenNoteProps {
  readonly variant: AlertVariant;
  readonly Icon: LucideIcon;
  readonly lines: readonly string[];
}

export function SpokenNote({ variant, Icon, lines }: SpokenNoteProps) {
  useSpoken(lines.join(' '));
  return (
    <Alert variant={variant}>
      <Icon />
      <AlertDescription className="text-foreground">
        {lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </AlertDescription>
    </Alert>
  );
}
