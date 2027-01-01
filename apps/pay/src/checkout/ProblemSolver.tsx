import { Button } from '@zkpay/ui/components/button';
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
import { PasteButton } from '@zkpay/ui/components/paste-button';
import { TextField } from '@zkpay/ui/components/text-field';
import { focusTarget } from '@zkpay/ui/lib/focus-target';
import { ChevronLeftIcon, ChevronRightIcon, LifeBuoyIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { RecordLink } from '../components/RecordLink.tsx';
import { TxLookupReport } from '../components/TxLookupReport.tsx';
import { usePayEnvironment } from '../environment.ts';
import { useText } from '../language.tsx';
import type { VerifiedPayment } from '../pipeline.ts';
import { expectedOf } from '../tx-verdict.ts';
import { useTxLookup, type TxLookup } from '../use-tx-lookup.ts';

const PROBLEMS = ['missing', 'warning', 'stuck', 'refund'] as const;
type Problem = (typeof PROBLEMS)[number];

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

function WalletWarning({ isChannel }: { readonly isChannel: boolean }) {
  const { problem: text } = useText();
  return (
    <div className="flex flex-col gap-3 text-sm text-pretty">
      {isChannel ? null : <p>{text.warningFirstSend}</p>}
      <p>{text.warningLookalike}</p>
    </div>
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

interface ContactProps {
  readonly payment: VerifiedPayment;
  readonly transaction: string | undefined;
}

function Contact({ payment, transaction }: ContactProps) {
  const { problem: text } = useText();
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
        <RecordLink id={id} variant="ghost">
          {text.openRecord}
        </RecordLink>
      </div>
    </section>
  );
}

interface ProblemSolverProps {
  readonly payment: VerifiedPayment;
  readonly isChannel: boolean;
}

interface ConversationProps extends ProblemSolverProps {
  readonly onClose: () => void;
}

function Conversation({ payment, isChannel, onClose }: ConversationProps) {
  const { problem: text } = useText();
  const { apiBaseUrl, fetchFn, options, changeSource } = usePayEnvironment();
  const [problem, setProblem] = useState<Problem>();
  const title = useRef<HTMLHeadingElement>(null);
  const lookup = useTxLookup({
    expected: expectedOf(payment),
    paymentRef: payment.paymentRef,
    apiBaseUrl,
    rpcOverrideUrls: options.rpcOverrideUrls,
    fetchFn,
  });
  const { result } = lookup;
  const transaction = result === null || result.status === 'invalid_hash' ? undefined : result.txHash;

  const show = (next: Problem | undefined): void => {
    focusTarget(title.current);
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
        {problem === 'warning' ? <WalletWarning isChannel={isChannel} /> : null}
        {problem === 'stuck' ? <StuckPayment /> : null}
        {problem === 'refund' ? <RefundQuestion /> : null}
        <Contact payment={payment} transaction={transaction} />
      </DialogBody>
    </>
  );
}

export function ProblemSolver({ payment, isChannel }: ProblemSolverProps) {
  const { problem: text } = useText();
  const [isOpen, setIsOpen] = useState(false);
  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger render={<Button variant="ghost" className="-ms-4" />}>
        <LifeBuoyIcon />
        {text.title}
      </DialogTrigger>
      <DialogContent>
        <Conversation
          payment={payment}
          isChannel={isChannel}
          onClose={() => {
            setIsOpen(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
