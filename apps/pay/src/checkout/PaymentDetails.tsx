import { CopyValue } from '@zkpay/ui/components/copy-value';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@zkpay/ui/components/dialog';
import { Disclosure } from '@zkpay/ui/components/disclosure';
import { Fact, FactList } from '@zkpay/ui/components/fact-list';
import { TEXT_LINK_CLASSES } from '@zkpay/ui/components/link';
import { IdText } from '@zkpay/ui/payment/id-text';
import { cn } from 'cn';
import { ContractStatus } from '../components/ContractStatus.tsx';
import { Note } from '../components/Note.tsx';
import { RecipientAddress } from '../components/RecipientAddress.tsx';
import { RecordLink } from '../components/RecordLink.tsx';
import { useText } from '../language.tsx';
import type { VerifiedPayment } from '../pipeline.ts';

function DestinationCheck({ check: { status } }: { readonly check: VerifiedPayment['destinationCheck'] }) {
  const { details, warnings } = useText();
  const sentences = {
    accepted: details.destinationAccepted,
    refused: warnings.refused,
    unchecked: details.destinationUnchecked,
  };
  return <Note>{sentences[status]}</Note>;
}

export function PaymentDetails({ payment }: { readonly payment: VerifiedPayment }) {
  const { details: text } = useText();
  const { id, display, destinationCheck, paymentRef } = payment;
  return (
    <Dialog>
      <DialogTrigger className={cn(TEXT_LINK_CLASSES, '-my-3 inline-flex min-h-11 items-center')}>
        {text.title}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{text.title}</DialogTitle>
        </DialogHeader>
        <DialogBody className="gap-6">
          <ContractStatus isVerified />
          <RecipientAddress terms={payment} label={text.recipient}>
            <p className="text-sm font-medium text-warning">{text.doNotSend}</p>
            <DestinationCheck check={destinationCheck} />
          </RecipientAddress>
          <FactList>
            {display.contractAddress === undefined ? null : (
              <Fact name={text.tokenAddress}>
                <CopyValue long>{display.contractAddress}</CopyValue>
              </Fact>
            )}
            <Fact name={text.ref}>
              <CopyValue>{paymentRef}</CopyValue>
            </Fact>
            <Fact name={text.record}>
              <span className="block pb-2 text-muted-foreground">{text.recordHint}</span>
              <IdText id={id} />
            </Fact>
          </FactList>
          <Disclosure title={text.exchangeAsks} className="border-y">
            {text.exchangeAnswer}
          </Disclosure>
          <RecordLink id={id} variant="outline">
            {text.openRecord}
          </RecordLink>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
