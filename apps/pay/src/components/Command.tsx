import { CopyValue } from '@zkpay/ui/components/copy-value';
import { cn } from 'cn';
import { Fragment } from 'react';

interface CommandProps {
  readonly className?: string;
  readonly children: string;
}

export function Command({ className, children }: CommandProps) {
  return (
    <code dir="ltr" className={cn('block', className)}>
      <CopyValue>
        {children.split(' ').map((argument, index) => (
          <Fragment key={index}>
            {index === 0 ? null : ' '}
            <span className="inline-block max-w-full wrap-anywhere">{argument}</span>
          </Fragment>
        ))}
      </CopyValue>
    </code>
  );
}
