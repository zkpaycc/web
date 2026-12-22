export const RECORD_LOCAL = [
  'summary',
  'payment-address',
  'bound-destination',
  'balances',
  'history',
  'receive-card',
  'anatomy',
] as const;

export type RecordLocalElement = (typeof RECORD_LOCAL)[number];
