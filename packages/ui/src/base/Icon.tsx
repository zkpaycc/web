import type { ReactElement } from 'react';

export type BaseIconName =
  | 'check'
  | 'info'
  | 'clock'
  | 'pause'
  | 'plus'
  | 'arrow-down'
  | 'alert'
  | 'copy'
  | 'close'
  | 'external'
  | 'chevron-start'
  | 'chevron-end';

export type PaymentIconName =
  | 'eye'
  | 'progress'
  | 'check-clock'
  | 'half-circle'
  | 'swap'
  | 'branch'
  | 'list';

export type IconName = BaseIconName | PaymentIconName;

export interface IconProps {
  readonly name: IconName;
  readonly label?: string;
  readonly mirrorInRtl?: boolean;
  readonly className?: string;
}

const PATHS: Readonly<Record<IconName, string>> = {
  check: 'M5 13l4 4L19 7',
  info: 'M12 16v-4m0-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  clock: 'M12 6v6l4 2m5-2a9 9 0 11-18 0 9 9 0 0118 0z',
  pause: 'M10 7v10m4-10v10',
  plus: 'M12 5v14m-7-7h14',
  'arrow-down': 'M12 5v14m0 0l-5-5m5 5l5-5',
  alert: 'M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z',
  copy: 'M8 8h10v12H8zM6 16H4V4h10v2',
  close: 'M6 6l12 12M18 6L6 18',
  external: 'M14 4h6v6m0-6L10 14M18 14v5H5V6h5',
  'chevron-start': 'M15 6l-6 6 6 6',
  'chevron-end': 'M9 6l6 6-6 6',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7zm10 3a3 3 0 100-6 3 3 0 000 6z',
  progress: 'M12 3a9 9 0 11-6.36 2.64',
  'check-clock': 'M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z',
  'half-circle': 'M12 3a9 9 0 000 18V3z',
  swap: 'M7 7h11m0 0l-3-3m3 3l-3 3M17 17H6m0 0l3 3m-3-3l3-3',
  branch: 'M6 3v12m0 0a3 3 0 106 0 3 3 0 00-6 0zm12-9a3 3 0 10-6 0 3 3 0 006 0zm-3 3a6 6 0 01-6 6',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
};

const MIRROR_DEFAULT = new Set<IconName>(['chevron-start', 'chevron-end', 'external']);

export function Icon({ name, label, mirrorInRtl, className }: IconProps): ReactElement {
  const shouldMirror = mirrorInRtl ?? MIRROR_DEFAULT.has(name);
  const classes = ['zk-icon', shouldMirror ? 'zk-icon--mirror' : '', className ?? '']
    .filter(Boolean)
    .join(' ');

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={classes}
      aria-hidden={label === undefined ? true : undefined}
      role={label !== undefined ? 'img' : undefined}
      aria-label={label}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
