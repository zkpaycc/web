import { buttonVariants } from '@zkpay/ui/components/button';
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
import { Link } from '@zkpay/ui/components/link';
import { AddressBlock } from '@zkpay/ui/payment/address-block';
import { IdText } from '@zkpay/ui/payment/id-text';
import { ContractStatus } from '../components/ContractStatus.tsx';
import { usePayEnvironment } from '../environment.ts';
import { useText } from '../language.tsx';
import type { VerifiedPayment } from '../pipeline.ts';

function DestinationCheck({ check: { status } }: { readonly check: VerifiedPayment['destinationCheck'] }) {
  const { details, warnings } = useText();
  const sentences = {
    accepted: details.destinationAccepted,
    refused: warnings.refused,
    unchecked: details.destinationUnchecked,
  };
  return <p className="text-sm text-pretty text-muted-foreground">{sentences[status]}</p>;
}

export function PaymentDetails({ payment }: { readonly payment: VerifiedPayment }) {
  const { details: text } = useText();
  const { href } = usePayEnvironment();
  const { id, destination, display, caseSensitive, destinationCheck, paymentRef } = payment;
  return (
    <Dialog>
      <DialogTrigger className="-my-3 inline-flex min-h-11 items-center rounded-md font-medium text-primary underline decoration-1 underline-offset-4 hover:decoration-2">
        {text.title}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{text.title}</DialogTitle>
        </DialogHeader>
        <DialogBody className="gap-6">
          <ContractStatus isVerified />
          <AddressBlock
            label={text.recipient}
            address={destination}
            network={display.networkName}
            caseSensitive={caseSensitive}
            copyable={false}
          >
            <p className="text-sm font-medium text-warning">{text.doNotSend}</p>
            <DestinationCheck check={destinationCheck} />
          </AddressBlock>
          <FactList>
            {display.contractAddress === undefined ? null : (
              <Fact name={text.tokenAddress}>
                <CopyValue className="break-all">{display.contractAddress}</CopyValue>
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
          <Link href={href(`/x/${id}`)} className={buttonVariants({ variant: 'outline' })}>
            {text.openRecord}
          </Link>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
