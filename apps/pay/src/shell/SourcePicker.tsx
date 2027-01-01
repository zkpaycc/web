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
import { useEffect, useRef, useState } from 'react';
import { Note } from '../components/Note.tsx';
import { useText } from '../language.tsx';
import { PAY_REGISTRY } from '../registry.ts';
import { findSourceProblem, isRpcUrl, type SourceProblem } from '../rpc.ts';

const OTHER = 'other';

interface TypedSourceProblem {
  readonly url: string;
  readonly kind: SourceProblem | 'malformed';
}

interface SourceFormProps {
  readonly caip2: string;
  readonly networkName: string;
  readonly urls: readonly string[];
  readonly onChoose: (url: string) => void;
}

function SourceForm({ caip2, networkName, urls, onChoose }: SourceFormProps) {
  const { source: text } = useText();
  const [chosen, setChosen] = useState(urls[0] ?? OTHER);
  const [typed, setTyped] = useState('');
  const [problem, setProblem] = useState<TypedSourceProblem>();
  const [isChecking, setIsChecking] = useState(false);
  const isOpen = useRef(false);
  const errors = {
    malformed: text.refused,
    another_network: text.anotherNetwork(networkName),
    no_answer: text.noAnswer,
  };

  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
    };
  }, []);

  const chooseTyped = async (url: string): Promise<void> => {
    if (!isRpcUrl(url)) {
      setProblem({ url, kind: 'malformed' });
      return;
    }
    setIsChecking(true);
    const kind = await findSourceProblem(caip2, url);
    if (!isOpen.current) return;
    setIsChecking(false);
    if (kind === undefined) onChoose(url);
    else setProblem({ url, kind });
  };

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (chosen === OTHER) void chooseTyped(typed.trim());
        else onChoose(chosen);
      }}
    >
      <ChoiceField
        label={text.label(networkName)}
        value={chosen}
        choices={[
          ...urls.map((url) => ({ value: url, label: <CopyValue long>{url}</CopyValue> })),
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
          error={problem?.url === typed.trim() ? errors[problem.kind] : undefined}
          value={typed}
          onValueChange={setTyped}
        />
      ) : null}
      <Note>{text.privacy}</Note>
      <Button type="submit" busy={isChecking}>
        {text.use}
      </Button>
    </form>
  );
}

interface SourcePickerProps extends Pick<SourceFormProps, 'urls' | 'onChoose'> {
  readonly caip2: string | undefined;
  readonly onClose: () => void;
}

export default function SourcePicker({ caip2, urls, onChoose, onClose }: SourcePickerProps) {
  const { source: text } = useText();
  const [last, setLast] = useState<{ readonly caip2: string; readonly urls: readonly string[] }>();

  useEffect(() => {
    if (caip2 !== undefined) setLast({ caip2, urls });
  }, [caip2, urls]);

  const activeCaip2 = caip2 ?? last?.caip2;
  const activeUrls = caip2 !== undefined ? urls : (last?.urls ?? urls);
  const networkName = activeCaip2 === undefined ? '' : (PAY_REGISTRY.getNetwork(activeCaip2)?.name ?? activeCaip2);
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
          {activeCaip2 === undefined ? null : (
            <SourceForm
              key={activeCaip2}
              caip2={activeCaip2}
              networkName={networkName}
              urls={activeUrls}
              onChoose={onChoose}
            />
          )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
