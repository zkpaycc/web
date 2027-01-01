import { markedGroup } from '@zkpay/core';
import { cn } from 'cn';
import { CopyIcon } from 'lucide-react';
import { useId, useMemo, type ComponentProps } from 'react';
import type { ButtonProps } from '@zkpay/ui/components/button';
import { CopyButton } from '@zkpay/ui/components/copy-button';
import { CopyValue } from '@zkpay/ui/components/copy-value';
import { ButtonSkeleton, Skeleton } from '@zkpay/ui/components/skeleton';
import { useUiStrings } from '@zkpay/ui/components/ui-provider';

const BLOCK_CLASSES = 'flex min-w-0 flex-col gap-2';
const TITLE_ROW_CLASSES = 'flex flex-wrap items-center justify-between gap-x-3 gap-y-2';
const FRAME_CLASSES = 'flex flex-col gap-3 rounded-xl border bg-muted/65 p-3 sm:p-4 dark:bg-muted/80';
/** Margins instead of spaces, so that a copy by hand gets the address in one piece. */
const GROUP_CLASSES = 'me-2 inline-block last:me-0';
/** The margins make up for the padding and the borders, so that an address wraps like its placeholder. */
const MARK_CLASSES =
  '-ms-1.25 me-0.75 rounded-sm border-s border-e border-b-2 border-mark-line bg-mark px-1 leading-normal font-semibold';

interface AddressGroupsProps {
  readonly groups: readonly string[];
  readonly marked: number;
}

function AddressGroups({ groups, marked }: AddressGroupsProps) {
  return groups.map((group, index) => (
    <span
      key={index}
      data-marked={index === marked || undefined}
      className={cn(GROUP_CLASSES, index === marked && MARK_CLASSES)}
    >
      {group}
    </span>
  ));
}

interface AddressBlockProps extends ComponentProps<'div'> {
  readonly address: string;
  readonly network: string;
  readonly caseSensitive: boolean;
  readonly label?: string;
  readonly copyable?: boolean;
  readonly copyVariant?: ButtonProps['variant'];
  readonly isCopyInTitle?: boolean;
}

function AddressBlock({
  address,
  network,
  caseSensitive,
  label,
  copyable = true,
  copyVariant = 'outline',
  isCopyInTitle = false,
  className,
  children,
  ...props
}: AddressBlockProps) {
  const strings = useUiStrings();
  const titleId = useId();
  const { groups, index: marked } = useMemo(() => markedGroup(address), [address]);
  const title = label ?? strings.addressLabel(network);
  const check = marked >= 0 ? strings.checkMarkedGroup(groups[marked] ?? '') : undefined;
  const spoken = marked >= 0 ? strings.spellAddress(groups, marked, caseSensitive) : address;
  const copy = copyable ? (
    <CopyButton
      value={address}
      label={isCopyInTitle ? strings.copyThisAddress : strings.copyAddress(network)}
      variant={copyVariant}
      {...(isCopyInTitle ? { size: 'sm' } : { className: 'w-full' })}
      announcement={check === undefined ? undefined : `${strings.copied}. ${check}`}
    />
  ) : null;

  return (
    <div
      data-slot="address-block"
      role="group"
      aria-labelledby={titleId}
      className={cn(BLOCK_CLASSES, className)}
      {...props}
    >
      <div className={TITLE_ROW_CLASSES}>
        <span id={titleId} className="text-sm font-medium">
          {title}
        </span>
        {isCopyInTitle ? copy : null}
      </div>
      <div className={FRAME_CLASSES}>
        <CopyValue data-slot="address-groups" aria-hidden="true" className="text-base/loose">
          <AddressGroups groups={groups} marked={marked} />
        </CopyValue>
        <span className="sr-only select-none">{`${title}: ${spoken}`}</span>
        {isCopyInTitle ? null : copy}
      </div>
      {copyable && check !== undefined ? (
        <p className="text-sm text-pretty text-muted-foreground">{check}</p>
      ) : null}
      {children}
    </div>
  );
}

interface AddressPlaceholderProps {
  readonly network: string;
  readonly characters: number;
  readonly isCopyInTitle?: boolean;
}

/** An address that is still being checked must not be in the page yet. */
function AddressPlaceholder({ network, characters, isCopyInTitle = false }: AddressPlaceholderProps) {
  const strings = useUiStrings();
  const { groups } = markedGroup('0'.repeat(characters));
  return (
    <div data-slot="address-placeholder" aria-busy="true" className={BLOCK_CLASSES}>
      <div className={TITLE_ROW_CLASSES}>
        <span className="text-sm font-medium">{strings.addressLabel(network)}</span>
        {isCopyInTitle ? (
          <ButtonSkeleton size="sm">
            <CopyIcon />
            <span>{strings.copyThisAddress}</span>
          </ButtonSkeleton>
        ) : null}
      </div>
      <div className={FRAME_CLASSES}>
        <div dir="ltr" aria-hidden="true" className="font-mono text-base/loose">
          {groups.map((group, index) => (
            <Skeleton key={index} className={cn(GROUP_CLASSES, 'rounded-sm bg-border leading-normal')}>
              <span className="invisible">{group}</span>
            </Skeleton>
          ))}
        </div>
        <span className="sr-only">{strings.checkingAddress}</span>
        {isCopyInTitle ? null : <Skeleton className="h-11 rounded-lg bg-border" />}
      </div>
      <div aria-hidden="true" className="text-sm text-pretty">
        <Skeleton className="inline rounded-sm box-decoration-clone">
          <span className="invisible">{strings.checkMarkedGroup(groups[0] ?? '')}</span>
        </Skeleton>
      </div>
    </div>
  );
}

export { AddressBlock, AddressGroups, AddressPlaceholder };
