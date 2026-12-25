import { CheckIcon, CopyIcon } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Button, type ButtonProps } from '@zkpay/ui/components/button';
import { Field, FieldDescription, FieldLabel } from '@zkpay/ui/components/field';
import { Textarea } from '@zkpay/ui/components/textarea';
import { useAnnounce, useUiStrings } from '@zkpay/ui/components/ui-provider';

const CONFIRMATION_MS = 2200;

interface CopyButtonProps extends Pick<ButtonProps, 'variant' | 'size' | 'className'> {
  readonly value: string;
  readonly label: string;
  /** What a screen reader says after the copy, when "Copied" isn't enough. */
  readonly announcement?: string;
}

function CopyByHand({ value, label }: Pick<CopyButtonProps, 'value' | 'label'>) {
  const strings = useUiStrings();
  const id = useId();
  const field = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    field.current?.focus();
    field.current?.select();
  }, []);

  return (
    <Field className="basis-full">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Textarea
        ref={field}
        id={id}
        aria-describedby={`${id}-hint`}
        className="min-h-11 font-mono break-all"
        dir="ltr"
        translate="no"
        spellCheck={false}
        autoComplete="off"
        readOnly
        value={value}
      />
      <FieldDescription id={`${id}-hint`}>{strings.copyByHand}</FieldDescription>
    </Field>
  );
}

interface CopyPress {
  readonly presses: number;
  readonly result: 'none' | 'copied' | 'refused';
}

function CopyButton({ value, label, announcement, variant = 'outline', size, className }: CopyButtonProps) {
  const strings = useUiStrings();
  const announce = useAnnounce();
  const [{ presses, result }, setLastPress] = useState<CopyPress>({ presses: 0, result: 'none' });
  const isCopied = result === 'copied';
  const isIconOnly = size === 'icon' || size === 'icon-sm';

  useEffect(() => {
    if (!isCopied) return undefined;
    const reset = setTimeout(() => {
      setLastPress((last) => ({ ...last, result: 'none' }));
    }, CONFIRMATION_MS);
    return () => {
      clearTimeout(reset);
    };
  }, [presses, isCopied]);

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      setLastPress((last) => ({ presses: last.presses + 1, result: 'refused' }));
      return;
    }
    setLastPress((last) => ({ presses: last.presses + 1, result: 'copied' }));
    announce(announcement ?? strings.copiedValue(label));
  };

  return (
    <>
      {result === 'refused' ? <CopyByHand key={presses} value={value} label={label} /> : null}
      <Button
        data-slot="copy-button"
        data-copied={isCopied || undefined}
        variant={variant}
        size={size}
        className={className}
        aria-label={isIconOnly ? label : undefined}
        onClick={() => void copy()}
      >
        {isCopied ? <CheckIcon className="text-success" /> : <CopyIcon />}
        {isIconOnly ? null : (
          <span className="grid justify-items-start">
            <span className={isCopied ? 'invisible col-start-1 row-start-1' : 'col-start-1 row-start-1'}>{label}</span>
            {isCopied ? <span className="col-start-1 row-start-1">{strings.copied}</span> : null}
          </span>
        )}
      </Button>
    </>
  );
}

export { CopyButton };
