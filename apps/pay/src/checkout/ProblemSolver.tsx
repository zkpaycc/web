import { Button, buttonVariants } from '@zkpay/ui/components/button';
import { CopyButton } from '@zkpay/ui/components/copy-button';
import { CopyValue } from '@zkpay/ui/components/copy-value';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@zkpay/ui/components/dialog';
import { Link } from '@zkpay/ui/components/link';
import { PasteButton } from '@zkpay/ui/components/paste-button';
import { TextField } from '@zkpay/ui/components/text-field';
import { focusTarget } from '@zkpay/ui/lib/focus-target';
import { ChevronLeftIcon, ChevronRightIcon, LifeBuoyIcon } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { TxLookupReport } from '../components/TxLookupReport.tsx';
import { usePayEnvironment } from '../environment.ts';
import { useText } from '../language.tsx';
import type { VerifiedPayment } from '../pipeline.ts';
import { expectedOf } from '../tx-verdict.ts';
import { useTxLookup, type TxLookup } from '../use-tx-lookup.ts';

type Problem = 'missing' | 'stuck' | 'refund';

const PROBLEMS: readonly Problem[] = ['missing', 'stuck', 'refund'];

function Menu({ onChoose }: { readonly onChoose: (problem: Problem) => void }) {
  const { problem: text } = useText();
  return (
    <>
      <DialogDescription>{text.intro}</DialogDescription>
      <ul className="flex flex-col gap-2">
        {PROBLEMS.map((problem) => (
          <li key={problem}>
            <Button
              variant="outline"
              className="w-full justify-between text-start"
              onClick={() => {
                onChoose(problem);
              }}
            >
              {text[problem]}
              <ChevronRightIcon className="text-muted-foreground rtl:rotate-180" />
            </Button>
          </li>
        ))}
      </ul>
    </>
  );
}

interface MissingPaymentProps {
  readonly lookup: TxLookup;
  readonly onChangeSource: () => void;
}

function MissingPayment({ lookup, onChangeSource }: MissingPaymentProps) {
  const { problem: text, warnings } = useText();
  const [hash, setHash] = useState('');

  const change = (next: string): void => {
    setHash(next);
    lookup.clear();
  };
  const check = (wanted: string): void => {
    if (wanted.trim() !== '') void lookup.lookUp(wanted);
  };

  return (
    <>
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          check(hash);
        }}
      >
        <TextField kind="code" label={text.hash} hint={text.missingNext} value={hash} onValueChange={change} />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" busy={lookup.isLooking}>
            {text.check}
          </Button>
          <PasteButton
            onPaste={(pasted) => {
              change(pasted);
              check(pasted);
            }}
          />
        </div>
      </form>
      <TxLookupReport lookup={lookup} />
      {lookup.result?.status === 'rpc_error' ? (
        <Button variant="outline" className="self-start" onClick={onChangeSource}>
          {warnings.changeSource}
        </Button>
      ) : null}
    </>
  );
}

function StuckPayment() {
  const { problem: text } = useText();
  return (
    <div className="flex flex-col gap-3 text-sm text-pretty">
      <p>{text.stuckNext}</p>
      <p className="font-medium text-warning">{text.stuckCaution}</p>
    </div>
  );
}

function RefundQuestion() {
  const { problem: text } = useText();
  return (
    <div className="flex flex-col gap-3 text-sm text-pretty">
      <p>{text.refundNext}</p>
      <p>{text.refundPartial}</p>
    </div>
  );
}

function Contact({ payment, transaction }: { readonly payment: VerifiedPayment; readonly transaction?: string | undefined }) {
  const { problem: text } = useText();
  const { href } = usePayEnvironment();
  const { id, paymentRef } = payment;
  const forSeller = [
    `${text.copiedRef}: ${paymentRef}`,
    ...(transaction === undefined ? [] : [`${text.copiedTransaction}: ${transaction}`]),
  ].join('\n');
  return (
    <section className="flex flex-col gap-3 rounded-xl border bg-muted p-4 text-sm">
      <div className="flex flex-col gap-1">
        <h3 className="font-medium">{text.contact}</h3>
        <p className="text-pretty text-muted-foreground">{text.contactNext}</p>
      </div>
      <p>
        {text.copiedRef}: <CopyValue className="font-medium">{paymentRef}</CopyValue>
      </p>
      <div className="flex flex-wrap gap-2">
        <CopyButton value={forSeller} label={text.copyForSeller} />
        <Link href={href(`/x/${id}`)} className={buttonVariants({ variant: 'ghost' })}>
          {text.openRecord}
        </Link>
      </div>
    </section>
  );
}

interface ConversationProps {
  readonly payment: VerifiedPayment;
  readonly onClose: () => void;
}

function Conversation({ payment, onClose }: ConversationProps) {
  const { problem: text } = useText();
  const { apiBaseUrl, fetchFn, options, changeSource } = usePayEnvironment();
  const [problem, setProblem] = useState<Problem>();
  const title = useRef<HTMLHeadingElement>(null);
  const expected = useMemo(() => expectedOf(payment), [payment]);
  const lookup = useTxLookup({
    expected,
    paymentRef: payment.paymentRef,
    apiBaseUrl,
    fetchFn,
    ...(options.rpcOverrideUrls === undefined ? {} : { rpcOverrideUrls: options.rpcOverrideUrls }),
  });
  const { result } = lookup;
  const transaction = result === null || result.status === 'invalid_hash' ? undefined : result.txHash;

  const show = (next: Problem | undefined): void => {
    if (title.current !== null) focusTarget(title.current);
    lookup.clear();
    setProblem(next);
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle ref={title}>{problem === undefined ? text.title : text[problem]}</DialogTitle>
      </DialogHeader>
      <DialogBody key={problem ?? 'list'}>
        {problem === undefined ? (
          <Menu onChoose={show} />
        ) : (
          <Button
            variant="ghost"
            size="sm"
            className="-ms-3 self-start"
            onClick={() => {
              show(undefined);
            }}
          >
            <ChevronLeftIcon className="rtl:rotate-180" />
            {text.back}
          </Button>
        )}
        {problem === 'missing' ? (
          <MissingPayment
            lookup={lookup}
            onChangeSource={() => {
              onClose();
              changeSource(payment.display.caip2);
            }}
          />
        ) : null}
        {problem === 'stuck' ? <StuckPayment /> : null}
        {problem === 'refund' ? <RefundQuestion /> : null}
        <Contact payment={payment} transaction={transaction} />
      </DialogBody>
    </>
  );
}

export function ProblemSolver({ payment }: { readonly payment: VerifiedPayment }) {
  const { problem: text } = useText();
  const [isOpen, setIsOpen] = useState(false);
  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger render={<Button variant="ghost" />}>
        <LifeBuoyIcon />
        {text.title}
      </DialogTrigger>
      <DialogContent>
        <Conversation
          payment={payment}
          onClose={() => {
            setIsOpen(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
