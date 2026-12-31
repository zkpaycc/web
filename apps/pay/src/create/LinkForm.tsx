import type { RegistryClient } from '@zkpay/registry';
import { AssetMark } from '@zkpay/ui/brand/asset-mark';
import { ChainMark } from '@zkpay/ui/brand/chain-mark';
import { Alert, AlertDescription } from '@zkpay/ui/components/alert';
import { Button } from '@zkpay/ui/components/button';
import { FieldGroup } from '@zkpay/ui/components/field';
import { ExternalLink } from '@zkpay/ui/components/link';
import { SelectField } from '@zkpay/ui/components/select-field';
import { TextField } from '@zkpay/ui/components/text-field';
import { OctagonXIcon } from 'lucide-react';
import { useRef, useState, type FocusEvent } from 'react';
import { Money } from '../components/Money.tsx';
import { NetworkDown } from '../components/NetworkDown.tsx';
import { Note } from '../components/Note.tsx';
import { PageHeading } from '../components/PageHeading.tsx';
import { SplitCard } from '../components/SplitCard.tsx';
import { usePayEnvironment } from '../environment.ts';
import { useLanguage, usePageTitle, useText } from '../language.tsx';
import { createLink, type CreatedLink } from './create-link.ts';
import {
  OTHER_TOKEN,
  assetsOn,
  networkChoices,
  onNetwork,
  readDraft,
  type DraftReading,
  type LinkDraft,
  type LinkField,
} from './draft.ts';

const DESTINATION_GUIDE = 'https://docs.zkpay.cc/destinations';
/** In the order of the form, because the first wrong one gets the focus. */
const FIELDS: readonly LinkField[] = ['amount', 'tokenAddress', 'tokenDecimals', 'address'];

type Failure = 'unchecked' | 'failed';

interface Refusal {
  readonly field: LinkField;
  readonly message: string;
}

interface LinkFormProps {
  readonly registry: RegistryClient;
  readonly draft: LinkDraft;
  readonly takesFocus: boolean;
  readonly onChange: (draft: LinkDraft) => void;
  readonly onCreated: (link: CreatedLink) => void;
}

interface FieldsProps extends Pick<LinkFormProps, 'registry' | 'draft' | 'onChange'> {
  readonly reading: DraftReading;
  readonly problemOf: (field: LinkField) => string | undefined;
}

function Fields({ registry, draft, onChange, reading: { amountText }, problemOf }: FieldsProps) {
  const { create: text } = useText();
  const { open, closed } = networkChoices(registry);
  const edit = (changes: Partial<LinkDraft>): void => {
    onChange({ ...draft, ...changes });
  };
  return (
    <FieldGroup>
      <SelectField
        label={text.network}
        value={draft.network}
        options={[
          ...open.map(({ caip2, name, testnet }) => ({ value: caip2, label: testnet ? text.testNetwork(name) : name })),
          ...closed.map(({ caip2, name }) => ({ value: caip2, label: text.notOpen(name), disabled: true })),
        ]}
        onValueChange={(network) => {
          onChange(onNetwork(registry, draft, network));
        }}
      />
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] sm:gap-4">
        <TextField
          kind="amount"
          name="amount"
          label={text.amount}
          hint={text.amountHint}
          error={problemOf('amount')}
          value={amountText}
          onValueChange={(amount) => {
            edit({ amount });
          }}
        />
        <SelectField
          label={text.coin}
          value={draft.asset}
          options={[
            ...assetsOn(registry, draft.network).map(({ id, symbol }) => ({ value: id, label: symbol })),
            { value: OTHER_TOKEN, label: text.otherToken },
          ]}
          onValueChange={(asset) => {
            edit({ asset });
          }}
        />
      </div>
      {draft.asset === OTHER_TOKEN ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-[minmax(0,1fr)_7rem] sm:gap-4">
          <TextField
            kind="code"
            name="tokenAddress"
            label={text.tokenAddress}
            hint={text.tokenAddressHint}
            error={problemOf('tokenAddress')}
            value={draft.tokenAddress}
            onValueChange={(tokenAddress) => {
              edit({ tokenAddress });
            }}
          />
          <TextField
            kind="amount"
            name="tokenDecimals"
            label={text.tokenDecimals}
            error={problemOf('tokenDecimals')}
            value={draft.tokenDecimals}
            onValueChange={(tokenDecimals) => {
              edit({ tokenDecimals });
            }}
          />
        </div>
      ) : null}
      <TextField
        kind="code"
        name="address"
        label={text.address}
        hint={
          <>
            {text.addressHint} <ExternalLink href={DESTINATION_GUIDE}>{text.exchangeAddress}</ExternalLink>
          </>
        }
        error={problemOf('address')}
        value={draft.address}
        onValueChange={(address) => {
          edit({ address });
        }}
      />
    </FieldGroup>
  );
}

interface SummaryProps {
  readonly reading: DraftReading;
  readonly isChecking: boolean;
}

function Summary({ reading: { network, amountText, amount, coin }, isChecking }: SummaryProps) {
  const { create: text } = useText();
  return (
    <div className="flex flex-col gap-5 border-t pt-5 md:border-t-0 md:pt-0">
      <div className="flex flex-col gap-4">
        <h2 className="text-sm font-medium text-muted-foreground">{text.summaryHeading}</h2>
        <div className="flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-surface">
          <div className="flex flex-wrap items-center gap-2.5 text-sm font-medium">
            <span aria-hidden="true" className="flex shrink-0 items-center gap-1.5">
              {coin?.symbol !== undefined ? <AssetMark symbol={coin.symbol} className="size-5" /> : null}
              <ChainMark network={network.name} className="size-5" />
            </span>
            <span className="min-w-0">{network.name}</span>
          </div>
          {amountText.trim() === '' || amount === undefined || coin === undefined ? (
            <p className="text-sm text-pretty text-muted-foreground">{text.anyAmount}</p>
          ) : (
            <p className="text-2xl font-semibold tracking-tight tabular-nums">
              <Money amount={amount} coin={coin} />
            </p>
          )}
        </div>
        {network.family === 'eip155' && coin?.isNative === true ? <Note>{text.lowGas}</Note> : null}
      </div>
      <Button type="submit" size="lg" busy={isChecking} className="w-full">
        {text.submit}
      </Button>
    </div>
  );
}

export function LinkForm({ registry, draft, takesFocus, onChange, onCreated }: LinkFormProps) {
  const language = useLanguage();
  const { create: text } = language.text;
  const { options } = usePayEnvironment();
  const form = useRef<HTMLFormElement>(null);
  const attempt = useRef(0);
  const [left, setLeft] = useState<ReadonlySet<string>>(new Set());
  const [isChecking, setIsChecking] = useState(false);
  const [refusal, setRefusal] = useState<Refusal>();
  const [failure, setFailure] = useState<Failure>();
  usePageTitle(text.title);

  const reading = readDraft(draft, registry, language);
  const { network, problems, terms } = reading;
  const problemOf = (field: LinkField): string | undefined =>
    (left.has(field) ? problems[field] : undefined) ?? (refusal?.field === field ? refusal.message : undefined);

  const focusField = (field: LinkField): void => {
    form.current?.querySelector<HTMLInputElement>(`[name=${field}]`)?.focus();
  };

  const change = (next: LinkDraft): void => {
    attempt.current += 1;
    setIsChecking(false);
    setRefusal(undefined);
    setFailure(undefined);
    onChange(next);
  };

  const refuse = (field: LinkField, message: string): void => {
    setRefusal({ field, message });
    focusField(field);
  };

  const submit = async (): Promise<void> => {
    setLeft(new Set(FIELDS));
    const wrong = FIELDS.find((field) => problems[field] !== undefined);
    if (wrong !== undefined) focusField(wrong);
    if (terms === undefined) return;

    attempt.current += 1;
    const mine = attempt.current;
    setIsChecking(true);
    const outcome = await createLink(terms, registry, options).catch(() => ({ kind: 'failed' }) as const);
    if (attempt.current !== mine) return;

    setIsChecking(false);
    setFailure(outcome.kind === 'unchecked' || outcome.kind === 'failed' ? outcome.kind : undefined);
    if (outcome.kind === 'created') {
      onCreated(outcome.link);
    } else if (outcome.kind === 'refused') {
      refuse('address', text.refused[outcome.code] ?? text.refusedUnknown);
    } else if (outcome.kind === 'not_a_token') {
      refuse('tokenAddress', text.tokenInvalid);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <PageHeading takesFocus={takesFocus}>{text.title}</PageHeading>
        <p className="text-pretty text-muted-foreground">{text.intro}</p>
      </div>
      <form
        ref={form}
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
        onBlur={({ target }: FocusEvent<HTMLFormElement, HTMLElement>) => {
          if (target instanceof HTMLInputElement && target.value !== '') setLeft((fields) => new Set(fields).add(target.name));
        }}
      >
        <SplitCard
          side={<Summary reading={reading} isChecking={isChecking} />}
          footer={
            failure === undefined ? null : failure === 'unchecked' ? (
              <NetworkDown
                caip2={network.caip2}
                networkName={network.name}
                retry={{ isRunning: isChecking, start: () => void submit() }}
              >
                {text.unchecked}
              </NetworkDown>
            ) : (
              <Alert role="alert" variant="destructive">
                <OctagonXIcon />
                <AlertDescription>{text.failed}</AlertDescription>
              </Alert>
            )
          }
        >
          <Fields registry={registry} draft={draft} onChange={change} reading={reading} problemOf={problemOf} />
        </SplitCard>
      </form>
    </div>
  );
}
