import { cn } from 'cn';
import { CheckIcon, CopyIcon } from 'lucide-react';
import { buttonVariants } from '@zkpay/ui/components/button';

interface CopyButtonProps {
  readonly slot: string;
  readonly label: string;
  readonly variant: 'ghost' | 'outline';
}

/** `onCopyPress` handles the click, because the page is plain HTML. */
export function CopyButton({ slot, label, variant }: CopyButtonProps) {
  return (
    <button
      type="button"
      data-slot={slot}
      className={cn(buttonVariants({ variant, size: 'sm' }), 'group/copy noscript:hidden')}
    >
      <CopyIcon className="group-data-copied/copy:hidden" />
      <CheckIcon className="hidden text-success group-data-copied/copy:block" />
      <span>{label}</span>
    </button>
  );
}
