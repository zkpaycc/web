import { Button, Dialog, type ButtonVariant } from '@zkpay/ui';
import { useState, type ReactElement, type ReactNode } from 'react';

export interface AskFirstProps {
  readonly label: string;
  readonly question: string;
  readonly confirmLabel: string;
  readonly variant?: ButtonVariant;
  readonly busy?: boolean;
  readonly onConfirm: () => void;
  /** What the person has to know before saying yes. */
  readonly children: ReactNode;
}

/** A button for something that can't be taken back. */
export function AskFirst({
  label,
  question,
  confirmLabel,
  variant = 'danger',
  busy = false,
  onConfirm,
  children,
}: AskFirstProps): ReactElement {
  const [isOpen, setIsOpen] = useState(false);
  const close = (): void => {
    setIsOpen(false);
  };
  return (
    <>
      <Button
        variant={variant}
        busy={busy}
        onClick={() => {
          setIsOpen(true);
        }}
      >
        {label}
      </Button>
      <Dialog open={isOpen} onClose={close} title={question}>
        <div className="zk-stack">
          {children}
          <div className="zk-row">
            <Button
              variant="danger"
              onClick={() => {
                close();
                onConfirm();
              }}
            >
              {confirmLabel}
            </Button>
            <Button variant="quiet" onClick={close}>
              Cancel
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}
