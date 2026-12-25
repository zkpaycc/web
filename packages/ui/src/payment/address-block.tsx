import { markedGroup } from '@zkpay/core';
import { cn } from 'cn';
import { useMemo, type ReactNode } from 'react';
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
  'data-marked:-ms-1.25 data-marked:me-0.75 data-marked:rounded-sm data-marked:border-s data-marked:border-e data-marked:border-b-2 data-marked:border-mark-line data-marked:bg-mark data-marked:px-1 data-marked:leading-6 data-marked:font-semibold';

interface AddressBlockProps {
  readonly address: string;
  readonly network: string;
  readonly caseSensitive: boolean;
  /** Names the address when it isn't the payment address on the network. */
  readonly label?: string;
  /** False where a copy would be a mistake, as with the address of the recipient. */
  readonly copyable?: boolean;
  readonly className?: string;
  readonly children?: ReactNode;
}

function AddressBlock({
  address,
  network,
  caseSensitive,
  label,
  copyable = true,
  className,
  children,
}: AddressBlockProps) {
  const strings = useUiStrings();
  const { groups, index: marked } = useMemo(() => markedGroup(address), [address]);
  const title = label ?? strings.addressLabel(network);
  const check = marked >= 0 ? strings.checkMarkedGroup(groups[marked] ?? '') : undefined;
  const spoken = marked >= 0 ? strings.spellAddress(groups, marked, caseSensitive) : address;

  return (
    <div data-slot="address-block" className={cn(BLOCK_CLASSES, className)}>
      <span className="text-sm font-medium">{title}</span>
      <div className={FRAME_CLASSES}>
        <CopyValue data-slot="address-groups" aria-hidden="true" className="text-base/8">
          {groups.map((group, index) => (
            <span key={index} data-marked={index === marked || undefined} className={cn(GROUP_CLASSES, MARK_CLASSES)}>
              {group}
            </span>
          ))}
        </CopyValue>
        <span className="sr-only select-none">{`${title}: ${spoken}`}</span>
        {copyable ? (
          <CopyButton
            value={address}
            label={strings.copyAddress(network)}
            className="w-full"
            {...(check !== undefined ? { announcement: `${strings.copied}. ${check}` } : {})}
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
  /** How many characters an address has on this network. */
  readonly characters: number;
  readonly className?: string;
}

/** Keeps the place of an address that is still being checked, and so must not be in the page yet. */
function AddressPlaceholder({ network, characters, className }: AddressPlaceholderProps) {
  const strings = useUiStrings();
  const { groups } = markedGroup('0'.repeat(characters));
  return (
    <div data-slot="address-placeholder" aria-busy="true" className={cn(BLOCK_CLASSES, className)}>
      <span className="text-sm font-medium">{strings.addressLabel(network)}</span>
      <div className={FRAME_CLASSES}>
        <div dir="ltr" aria-hidden="true" className="font-mono text-base/8">
          {groups.map((group, index) => (
            <Skeleton key={index} className={cn(GROUP_CLASSES, 'rounded-sm bg-border leading-6')}>
              <span className="invisible">{group}</span>
            </Skeleton>
          ))}
        </div>
        <span className="sr-only">{strings.checkingAddress}</span>
        <Skeleton className="h-11 rounded-lg bg-border" />
      </div>
      <p aria-hidden="true" className="invisible text-sm text-pretty">
        {strings.checkMarkedGroup(groups[0] ?? '')}
      </p>
    </div>
  );
}

export { AddressBlock, AddressPlaceholder };
