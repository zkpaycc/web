import { CopyButton } from '@zkpay/ui/components/copy-button';
import { CopyValue } from '@zkpay/ui/components/copy-value';
import { useText } from '../language.tsx';

export function PaymentRef({ children }: { readonly children: string }) {
  const { record: text } = useText();
  return (
    <p className="text-sm text-muted-foreground">
      {text.ref}{' '}
      <span className="inline-flex items-center gap-1">
        <CopyValue className="text-foreground">{children}</CopyValue>
        <CopyButton variant="ghost" size="icon-sm" value={children} label={text.copyRef} />
      </span>
    </p>
  );
}
