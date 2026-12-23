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
  | 'chevron-end'
  | 'shield-check'
  | 'wallet'
  | 'qr'
  | 'sun'
  | 'moon'
  | 'globe'
  | 'search'
  | 'home'
  | 'receipt'
  | 'link'
  | 'webhook'
  | 'key'
  | 'users'
  | 'settings'
  | 'download'
  | 'logout'
  | 'help';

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
  copy: 'M8 8h11v12H8zM5 16H4a1 1 0 01-1-1V4a1 1 0 011-1h11a1 1 0 011 1v1',
  close: 'M6 6l12 12M18 6L6 18',
  external: 'M14 4h6v6m0-6L10 14M18 14v5H5V6h5',
  'chevron-start': 'M15 6l-6 6 6 6',
  'chevron-end': 'M9 6l6 6-6 6',
  'shield-check': 'M12 3l7 3v5c0 4.8-3 8.4-7 10-4-1.6-7-5.2-7-10V6l7-3zm-2.5 9l2 2 4-4',
  wallet: 'M3 7a2 2 0 012-2h14a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V7zm13 5h4',
  qr: 'M4 4h6v6H4V4zm10 0h6v6h-6V4zM4 14h6v6H4v-6zm10 0h2v2h-2v-2zm4 0h2v6h-6v-2h4v-4z',
  sun: 'M12 4V2m0 20v-2M4 12H2m20 0h-2m-2.3-5.7l1.4-1.4M4.9 19.1l1.4-1.4m0-11.4L4.9 4.9m14.2 14.2l-1.4-1.4M16 12a4 4 0 11-8 0 4 4 0 018 0z',
  moon: 'M20 14.5A8.5 8.5 0 019.5 4 7.5 7.5 0 1020 14.5z',
  globe: 'M12 21a9 9 0 100-18 9 9 0 000 18zM3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 010 18M12 3a14 14 0 000 18',
  search: 'M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z',
  home: 'M3 10.5L12 3l9 7.5V20a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1v-9.5z',
  receipt: 'M5 3h14v18l-2.5-1.8L14 21l-2-1.8L10 21l-2.5-1.8L5 21V3zm4 5h6m-6 4h6m-6 4h4',
  link: 'M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71',
  webhook: 'M18 16.98h-5.99c-1.1 0-1.95.94-2.48 1.9A4 4 0 012 17c.01-.7.2-1.4.57-2m15.43 2a4 4 0 00-1-7.87M12 6a4 4 0 013.46 6M9 12a3 3 0 116 0',
  key: 'M15 7a4 4 0 10-3.46 6H4v4h3v-2h2v-2h2.54A4 4 0 0015 7z',
  users: 'M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2m8-10a4 4 0 100-8 4 4 0 000 8zm14 10v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75',
  settings: 'M12 15a3 3 0 100-6 3 3 0 000 6zm7.4-2.3l1.6-1.3-1.6-2.8-2 .5a6.8 6.8 0 00-1.6-.9L15.4 6h-3.2l-.4 2.2c-.6.2-1.1.5-1.6.9l-2-.5-1.6 2.8 1.6 1.3a6.5 6.5 0 000 1.8l-1.6 1.3 1.6 2.8 2-.5c.5.4 1 .7 1.6.9l.4 2.2h3.2l.4-2.2c.6-.2 1.1-.5 1.6-.9l2 .5 1.6-2.8-1.6-1.3c.1-.6.1-1.2 0-1.8z',
  download: 'M12 3v12m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2',
  logout: 'M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4m7 14l5-5-5-5m5 5H9',
  help: 'M9.09 9a3 3 0 015.83 1c0 2-3 3-3 3m.08 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7zm10 3a3 3 0 100-6 3 3 0 000 6z',
  progress: 'M12 3a9 9 0 11-6.36 2.64',
  'check-clock': 'M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z',
  'half-circle': 'M12 3a9 9 0 000 18V3z',
  swap: 'M7 7h11m0 0l-3-3m3 3l-3 3M17 17H6m0 0l3 3m-3-3l3-3',
  branch: 'M6 3v12m0 0a3 3 0 106 0 3 3 0 00-6 0zm12-9a3 3 0 10-6 0 3 3 0 006 0zm-3 3a6 6 0 01-6 6',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
};

const MIRROR_DEFAULT = new Set<IconName>(['chevron-start', 'chevron-end', 'external', 'logout']);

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
      strokeWidth={1.9}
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
