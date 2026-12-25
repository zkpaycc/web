import { Button } from '@zkpay/ui/components/button';
import { ChoiceField } from '@zkpay/ui/components/choice-field';
import { CopyValue } from '@zkpay/ui/components/copy-value';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@zkpay/ui/components/dialog';
import { TextField } from '@zkpay/ui/components/text-field';
import { useState } from 'react';
import { useText } from '../language.tsx';
import { PAY_REGISTRY } from '../registry.ts';
import { isRpcUrl } from '../rpc.ts';

const OTHER = 'other';

interface SourceFormProps {
  readonly networkName: string;
  /** The first is the one in use. */
  readonly urls: readonly string[];
  readonly onChoose: (url: string) => void;
}

function SourceForm({ networkName, urls, onChoose }: SourceFormProps) {
  const { source: text } = useText();
  const [chosen, setChosen] = useState(urls[0] ?? OTHER);
  const [typed, setTyped] = useState('');
  const [isRefused, setIsRefused] = useState(false);

  const submit = (): void => {
    const url = chosen === OTHER ? typed.trim() : chosen;
    if (isRpcUrl(url)) onChoose(url);
    else setIsRefused(true);
  };

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <ChoiceField
        label={text.label(networkName)}
        value={chosen}
        choices={[
          ...urls.map((url) => ({ value: url, label: <CopyValue className="break-all">{url}</CopyValue> })),
          { value: OTHER, label: text.other },
        ]}
        onValueChange={setChosen}
      />
      {chosen === OTHER ? (
        <TextField
          autoFocus
          kind="url"
          label={text.otherUrl}
          hint={text.otherHint}
          error={isRefused ? text.refused : undefined}
          value={typed}
          onValueChange={(url) => {
            setTyped(url);
            setIsRefused(false);
          }}
        />
      ) : null}
      <p className="text-sm text-pretty text-muted-foreground">{text.privacy}</p>
      <Button type="submit">{text.use}</Button>
    </form>
  );
}

interface SourcePickerProps extends Pick<SourceFormProps, 'urls' | 'onChoose'> {
  readonly caip2: string | undefined;
  readonly onClose: () => void;
}

export default function SourcePicker({ caip2, urls, onChoose, onClose }: SourcePickerProps) {
  const { source: text } = useText();
  const networkName = caip2 === undefined ? '' : (PAY_REGISTRY.getNetwork(caip2)?.name ?? caip2);
  return (
    <Dialog
      open={caip2 !== undefined}
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{text.title}</DialogTitle>
          <DialogDescription>{text.intro(networkName)}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <SourceForm networkName={networkName} urls={urls} onChoose={onChoose} />
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
