import { cn } from 'cn';
import type { ComponentProps } from 'react';
import { HALF_PATH, HALF_TURN, LETTER_PATHS, LOGO_WIDTH, MARK_SIZE } from './mark.ts';

/** Takes the colour of the text around it. */
function ZkpayLogo({ className, ...props }: ComponentProps<'svg'>) {
  return (
    <svg
      viewBox={`0 0 ${String(LOGO_WIDTH)} ${String(MARK_SIZE)}`}
      fill="currentColor"
      role="img"
      aria-label="zkpay"
      className={cn('h-5 w-auto', className)}
      {...props}
    >
      <path d={HALF_PATH} />
      <path d={HALF_PATH} transform={HALF_TURN} />
      {Object.entries(LETTER_PATHS).map(([letter, path]) => (
        <path key={letter} d={path} />
      ))}
    </svg>
  );
}

export { ZkpayLogo };
