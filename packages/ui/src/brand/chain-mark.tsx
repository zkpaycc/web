import { cn } from 'cn';
import type { ComponentProps, ReactNode } from 'react';

const ETHEREUM = (
  <>
    <circle cx="16" cy="16" r="16" fill="#627eea" />
    <g fill="#ffffff">
      <path fillOpacity="0.602" d="M16.498 4v8.87l7.497 3.35z" />
      <path d="M16.498 4L9 16.22l7.498-3.35z" />
      <path fillOpacity="0.602" d="M16.498 21.968v6.027L24 17.616z" />
      <path d="M16.498 27.995v-6.028L9 17.616z" />
      <path fillOpacity="0.2" d="M16.498 20.573l7.497-4.353-7.497-3.348z" />
      <path fillOpacity="0.602" d="M9 16.22l7.498 4.353v-7.701z" />
    </g>
  </>
);

const BASE = (
  <path
    fill="#0052ff"
    d="M15.97 32C24.82 32 32 24.84 32 16S24.82 0 15.97 0C7.57 0 .68 6.45 0 14.65h21.19v2.7H0C.68 25.55 7.57 32 15.97 32z"
  />
);

const BNB = (
  <>
    <circle cx="16" cy="16" r="16" fill="#f3ba2f" />
    <path
      fill="#ffffff"
      d="M12.116 14.404L16 10.52l3.886 3.886 2.26-2.26L16 6l-6.144 6.144 2.26 2.26zM6 16l2.26-2.26L10.52 16l-2.26 2.26L6 16zm6.116 1.596L16 21.48l3.886-3.886 2.26 2.259L16 26l-6.144-6.144-.003-.003 2.263-2.257zM21.48 16l2.26-2.26L26 16l-2.26 2.26L21.48 16zm-3.188-.002h.002V16L16 18.294l-2.291-2.29-.004-.004.004-.003.401-.402.195-.195L16 13.706l2.293 2.293z"
    />
  </>
);

const SOLANA = (
  <>
    <circle cx="16" cy="16" r="16" fill="#141418" />
    <path fill="#14f195" d="M10.6 9h13.6l-2.8 3H7.8z" />
    <path fill="#63d3d4" d="M7.8 14.5h13.6l2.8 3H10.6z" />
    <path fill="#9945ff" d="M10.6 20h13.6l-2.8 3H7.8z" />
  </>
);

const SUI = (
  <>
    <circle cx="16" cy="16" r="16" fill="#4da2ff" />
    <path
      fill="#ffffff"
      d="M16 6.2c3.9 4.9 6.8 8.6 6.8 12.1a6.8 6.8 0 1 1-13.6 0C9.2 14.8 12.1 11.1 16 6.2zm0 4.7c-2.2 2.9-3.8 5.3-3.8 7.4a3.8 3.8 0 0 0 7.6 0c0-2.1-1.6-4.5-3.8-7.4z"
    />
  </>
);

const UNKNOWN = <circle cx="16" cy="16" r="11" fill="none" stroke="currentColor" strokeWidth="2.5" />;

/** In the order they are tried, so that Base Sepolia is Base and Ethereum Sepolia is Ethereum. */
const MARKS: readonly (readonly [firstWords: string, mark: ReactNode])[] = [
  ['Ethereum', ETHEREUM],
  ['Base', BASE],
  ['BNB', BNB],
  ['Solana', SOLANA],
  ['Sui', SUI],
];

interface MarkProps extends ComponentProps<'svg'> {
  readonly children: ReactNode;
}

function Mark({ className, ...props }: MarkProps) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn('size-5 shrink-0', className)} {...props} />
  );
}

/** Sits next to the name of a network, which is what a screen reader reads. */
function ChainMark({ network, ...props }: Omit<MarkProps, 'children'> & { readonly network: string }) {
  const mark = MARKS.find(([firstWords]) => network.startsWith(firstWords))?.[1] ?? UNKNOWN;
  return <Mark {...props}>{mark}</Mark>;
}

export { BNB, ChainMark, ETHEREUM, Mark, SOLANA, SUI };
