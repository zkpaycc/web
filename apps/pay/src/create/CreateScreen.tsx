import type { RegistryClient } from '@zkpay/registry';
import { useState } from 'react';
import { PAY_REGISTRY } from '../registry.ts';
import type { CreatedLink } from './create-link.ts';
import { newDraft } from './draft.ts';
import { LinkForm } from './LinkForm.tsx';
import { LinkReady } from './LinkReady.tsx';

interface CreateScreenProps {
  readonly registry?: RegistryClient;
}

export default function CreateScreen({ registry = PAY_REGISTRY }: CreateScreenProps) {
  const [draft, setDraft] = useState(() => newDraft(registry));
  const [link, setLink] = useState<CreatedLink>();
  const [isAnother, setIsAnother] = useState(false);

  if (link !== undefined) {
    return (
      <LinkReady
        link={link}
        onAnother={() => {
          setLink(undefined);
          setIsAnother(true);
        }}
      />
    );
  }
  return <LinkForm registry={registry} draft={draft} takesFocus={isAnother} onChange={setDraft} onCreated={setLink} />;
}
