export const FORWARD_LOCAL = [
  'header',
  'summary-sheet',
  'asset-actions',
  'recovery-panel',
] as const;

export type ForwardLocalElement = (typeof FORWARD_LOCAL)[number];
