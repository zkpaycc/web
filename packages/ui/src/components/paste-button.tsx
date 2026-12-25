import { ClipboardPasteIcon } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@zkpay/ui/components/button';
import { FieldDescription } from '@zkpay/ui/components/field';
import { useAnnounce, useUiStrings } from '@zkpay/ui/components/ui-provider';

interface PasteButtonProps {
  readonly onPaste: (text: string) => void;
  readonly className?: string;
}

/** Reads the clipboard only when it is pressed. */
function PasteButton({ onPaste, className }: PasteButtonProps) {
  const strings = useUiStrings();
  const announce = useAnnounce();
  const [isRefused, setIsRefused] = useState(false);

  const paste = async (): Promise<void> => {
    let text: string;
    try {
      text = await navigator.clipboard.readText();
    } catch {
      setIsRefused(true);
      announce(strings.pasteByHand);
      return;
    }
    setIsRefused(false);
    if (text.length > 0) onPaste(text);
  };

  return (
    <>
      <Button data-slot="paste-button" variant="outline" className={className} onClick={() => void paste()}>
        <ClipboardPasteIcon />
        {strings.paste}
      </Button>
      {isRefused ? <FieldDescription className="basis-full">{strings.pasteByHand}</FieldDescription> : null}
    </>
  );
}

export { PasteButton };
