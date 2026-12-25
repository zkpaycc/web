import { Spinner } from '@zkpay/ui/components/spinner';
import { ShieldCheckIcon } from 'lucide-react';
import { useText } from '../language.tsx';

export function ContractStatus({ isVerified }: { readonly isVerified: boolean }) {
  const { details: text } = useText();
  return (
    <div className="flex gap-3 text-sm">
      {isVerified ? (
        <ShieldCheckIcon aria-hidden="true" className="size-5 shrink-0 text-success" />
      ) : (
        <Spinner className="size-5 shrink-0 text-muted-foreground" />
      )}
      <div className="flex flex-col gap-1">
        <p className="font-medium">{isVerified ? text.contractVerified : text.contractChecking}</p>
        <p className="text-pretty text-muted-foreground">{text.contractNote}</p>
      </div>
    </div>
  );
}
