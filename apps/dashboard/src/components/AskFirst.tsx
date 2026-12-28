import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@zkpay/ui/components/alert-dialog';
import { Button, type ButtonProps } from '@zkpay/ui/components/button';
import { useState, type ReactElement, type ReactNode } from 'react';

export interface AskFirstProps {
  readonly label: string;
  readonly question: string;
  readonly confirmLabel: string;
  readonly variant?: ButtonProps['variant'];
  readonly size?: ButtonProps['size'];
  readonly className?: string;
  readonly busy?: boolean;
  readonly onConfirm: () => void;
  readonly children: ReactNode;
}

export function AskFirst({
  label,
  question,
  confirmLabel,
  variant = 'outline',
  size = 'sm',
  className,
  busy = false,
  onConfirm,
  children,
}: AskFirstProps): ReactElement {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <AlertDialog open={isOpen} onOpenChange={setIsOpen}>
      <AlertDialogTrigger render={<Button variant={variant} size={size} className={className} busy={busy} />}>
        {label}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogTitle>{question}</AlertDialogTitle>
        <AlertDialogDescription render={<div className="flex flex-col gap-2 text-sm text-pretty text-muted-foreground" />}>
          {children}
        </AlertDialogDescription>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button
            variant="destructive"
            onClick={() => {
              setIsOpen(false);
              onConfirm();
            }}
          >
            {confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
