const DAY_MS = 24 * 60 * 60 * 1000;
export const MOST_EXPORT_DAYS = 366;
export const EXPORT_TIMEOUT_MS = 300_000;

export interface ExportRange {
  readonly from: string;
  readonly to: string;
}

export function exportRange(): ExportRange {
  const end = new Date();
  return {
    from: new Date(end.getTime() - MOST_EXPORT_DAYS * DAY_MS).toISOString(),
    to: end.toISOString(),
  };
}
