import { cn } from 'cn';
import { useState } from 'react';
import { Button } from '@zkpay/ui/components/button';
import { CopyButton } from '@zkpay/ui/components/copy-button';
import { CopyValue } from '@zkpay/ui/components/copy-value';
import { useUiStrings } from '@zkpay/ui/components/ui-provider';

const PREFIX_LENGTH = 'zkpay1'.length;

function splitId(id: string): readonly string[] {
  const rest = id.slice(PREFIX_LENGTH).match(/.{1,4}/g) ?? [];
  return [id.slice(0, PREFIX_LENGTH), ...rest];
}

interface IdTextProps {
  readonly id: string;
  readonly className?: string;
}

/** A payment id, short until someone asks for all of it. It always copies whole. */
function IdText({ id, className }: IdTextProps) {
  const strings = useUiStrings();
  const [isWhole, setIsWhole] = useState(false);
  const groups = splitId(id);

  return (
    <div data-slot="id-text" className={cn('flex min-w-0 flex-col gap-2', className)}>
      {isWhole ? (
        <CopyValue className="text-sm/7 break-all">
          {groups.map((group, index) => (
            <span key={index} className="me-1.5 inline-block rounded-xs px-0.5 even:bg-secondary">
              {group}
            </span>
          ))}
        </CopyValue>
      ) : (
        <span className="text-sm">
          <CopyValue>{`${groups.slice(0, 2).join(' ')} ... ${id.slice(-4)}`}</CopyValue>{' '}
          <span className="text-muted-foreground">({strings.idLength(id.length)})</span>
        </span>
      )}
      <div className="flex flex-wrap gap-2">
        <CopyButton size="sm" value={id} label={strings.copy} />
        <Button
          size="sm"
          variant="ghost"
          aria-expanded={isWhole}
          onClick={() => {
            setIsWhole((whole) => !whole);
          }}
        >
          {isWhole ? strings.showLess : strings.showAll}
        </Button>
      </div>
    </div>
  );
}

export { IdText };
