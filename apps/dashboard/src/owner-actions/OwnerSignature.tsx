import { Button } from '@zkpay/ui/components/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@zkpay/ui/components/dialog';
import { useCallback, useState, type ReactElement } from 'react';
import type { ActionSignature } from '../account/account.ts';
import type { ApiClient } from '../api/client.ts';
import type { Merchant } from '../api/types.ts';
import type { Session } from '../session/session.ts';
import { signWithSessionWallet } from '../session/sign-with-session.ts';
import type { OwnerAction } from './actions.ts';
import { requestText } from './challenge.ts';

interface Question {
  readonly text: string;
  /** Missing once the owner has said yes and the wallet is open. */
  readonly answer?: (isWanted: boolean) => void;
}

export interface OwnerSignature {
  readonly signAsOwner: (action: OwnerAction) => Promise<ActionSignature | undefined>;
  /** Shows the text that is about to be signed. It has to be on the page. */
  readonly dialog: ReactElement;
}

export function useOwnerSignature(
  client: ApiClient,
  merchant: Merchant,
  session: Session,
): OwnerSignature {
  const [question, setQuestion] = useState<Question>();

  const signAsOwner = useCallback(
    async (action: OwnerAction): Promise<ActionSignature | undefined> => {
      const signer = { merchant, origin: window.location.origin };
      const { text, nonce } = await requestText(client, signer, action);
      const isWanted = await new Promise<boolean>((answer) => {
        setQuestion({ text, answer });
      });
      try {
        if (!isWanted) return undefined;
        setQuestion({ text });
        const signature = await signWithSessionWallet(session, text);
        return { action_nonce: nonce, action_signature: signature };
      } finally {
        setQuestion(undefined);
      }
    },
    [client, merchant, session],
  );

  return { signAsOwner, dialog: <OwnerDialog question={question} /> };
}

function OwnerDialog({ question }: { readonly question: Question | undefined }): ReactElement {
  const cancel = (): void => {
    question?.answer?.(false);
  };
  const isWalletOpen = question !== undefined && question.answer === undefined;
  return (
    <Dialog
      open={question !== undefined}
      onOpenChange={(open) => {
        if (!open && !isWalletOpen) cancel();
      }}
    >
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Check what you sign</DialogTitle>
          <DialogDescription>
            Your wallet shows the same words. Sign only if every line is what you want.
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <pre
            dir="ltr"
            translate="no"
            className="overflow-x-auto rounded-xl border bg-muted p-4 font-mono text-xs/relaxed whitespace-pre-wrap text-foreground"
          >
            {question?.text}
          </pre>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" disabled={isWalletOpen} onClick={cancel}>
            Cancel
          </Button>
          <Button
            busy={isWalletOpen}
            onClick={() => {
              question?.answer?.(true);
            }}
          >
            {isWalletOpen ? 'Sign it in your wallet' : 'Sign with my wallet'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
