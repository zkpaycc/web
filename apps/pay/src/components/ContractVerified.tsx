import { ShieldCheckIcon } from 'lucide-react';
import { useText } from '../language.tsx';

export function ContractVerified() {
  const { details: text } = useText();
  return (
    <div className="flex gap-3 text-sm">
      <ShieldCheckIcon aria-hidden="true" className="size-5 shrink-0 text-success" />
      <div className="flex flex-col gap-1">
        <p className="font-medium">{text.contractVerified}</p>
        <p className="text-pretty text-muted-foreground">{text.contractNote}</p>
      </div>
    </div>
  );
}
