import { markedGroup } from '@zkpay/core';
import { cn } from 'cn';
import { useId, useMemo, type ComponentProps } from 'react';
import type { ButtonProps } from '@zkpay/ui/components/button';
import { CopyButton } from '@zkpay/ui/components/copy-button';
import { CopyValue } from '@zkpay/ui/components/copy-value';
import { Skeleton } from '@zkpay/ui/components/skeleton';
import { useUiStrings } from '@zkpay/ui/components/ui-provider';

const BLOCK_CLASSES = 'flex min-w-0 flex-col gap-2';
const FRAME_CLASSES = 'flex flex-col gap-3 rounded-xl border bg-muted p-3 sm:p-4';
/** Inline groups with a margin between them, so that a copy by hand has no spaces or line breaks. */
const GROUP_CLASSES = 'me-2 inline-block last:me-0';
/** Padding and borders come out of the gaps, so that every address wraps like its placeholder. */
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
}

function AddressBlock({
  address,
  network,
  caseSensitive,
  label,
  copyable = true,
  copyVariant = 'outline',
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

  return (
    <div
      data-slot="address-block"
      role="group"
      aria-labelledby={titleId}
      className={cn(BLOCK_CLASSES, className)}
      {...props}
    >
      <span id={titleId} className="text-sm font-medium">
        {title}
      </span>
      <div className={FRAME_CLASSES}>
        <CopyValue data-slot="address-groups" aria-hidden="true" className="text-base/loose">
          <AddressGroups groups={groups} marked={marked} />
        </CopyValue>
        <span className="sr-only select-none">{`${title}: ${spoken}`}</span>
        {copyable ? (
          <CopyButton
            value={address}
            label={strings.copyAddress(network)}
            variant={copyVariant}
            className="w-full"
            announcement={check === undefined ? undefined : `${strings.copied}. ${check}`}
          />
        ) : null}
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
}

/** Keeps the place of an address that is still being checked, and so must not be in the page yet. */
function AddressPlaceholder({ network, characters }: AddressPlaceholderProps) {
  const strings = useUiStrings();
  const { groups } = markedGroup('0'.repeat(characters));
  return (
    <div data-slot="address-placeholder" aria-busy="true" className={BLOCK_CLASSES}>
      <span className="text-sm font-medium">{strings.addressLabel(network)}</span>
      <div className={FRAME_CLASSES}>
        <div dir="ltr" aria-hidden="true" className="font-mono text-base/loose">
          {groups.map((group, index) => (
            <Skeleton key={index} className={cn(GROUP_CLASSES, 'rounded-sm bg-border leading-normal')}>
              <span className="invisible">{group}</span>
            </Skeleton>
          ))}
        </div>
        <span className="sr-only">{strings.checkingAddress}</span>
        <Skeleton className="h-11 rounded-lg bg-border" />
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
