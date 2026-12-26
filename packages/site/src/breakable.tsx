import { Fragment } from 'react';

interface BreakableProps {
  /** The places between two of its characters. */
  readonly at: RegExp;
  readonly children: string;
}

/** Where there is little room, a long name breaks at these places instead of anywhere. */
export function Breakable({ at, children }: BreakableProps) {
  return children.split(at).map((part, index) => (
    <Fragment key={index}>
      {index === 0 ? null : <wbr className="hidden @max-lg:in-[td]:inline @max-3xs:inline" />}
      {part}
    </Fragment>
  ));
}
