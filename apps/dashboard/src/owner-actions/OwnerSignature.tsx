import { Button, Dialog } from '@zkpay/ui';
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

/** Shows the owner the whole text first, and opens the wallet only after a yes. */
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
      onClose={cancel}
      title="Check what you sign"
      surface="trust"
    >
      <div className="zk-stack">
        <p>Your wallet shows the same words. Sign only if every line is what you want.</p>
        <pre className="zk-mono">{question?.text}</pre>
        <div className="zk-row">
          <Button
            variant="primary"
            busy={isWalletOpen}
            onClick={() => {
              question?.answer?.(true);
            }}
          >
            {isWalletOpen ? 'Sign it in your wallet' : 'Sign with my wallet'}
          </Button>
          <Button variant="quiet" disabled={isWalletOpen} onClick={cancel}>
            Cancel
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
