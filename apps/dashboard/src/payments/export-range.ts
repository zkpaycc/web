const DAY_MS = 24 * 60 * 60 * 1000;
/** The longest time that one export covers. */
export const MOST_EXPORT_DAYS = 366;
export const EXPORT_TIMEOUT_MS = 300_000;

export interface ExportRange {
  readonly from: string;
  readonly to: string;
}

/** The newest range that fits into one export. */
export function exportRange(end: Date = new Date()): ExportRange {
  return {
    from: new Date(end.getTime() - MOST_EXPORT_DAYS * DAY_MS).toISOString(),
    to: end.toISOString(),
  };
}
