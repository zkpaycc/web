export const EXPLORER_HISTORY_STORAGE_KEY = 'zkpay.explorer.history' as const;

export function isExplorerHistoryEnabled(): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem(EXPLORER_HISTORY_STORAGE_KEY) === 'on';
  } catch {
    return false;
  }
}

export function setExplorerHistoryEnabled(enabled: boolean): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (enabled) {
      localStorage.setItem(EXPLORER_HISTORY_STORAGE_KEY, 'on');
    } else {
      localStorage.removeItem(EXPLORER_HISTORY_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota or private-mode errors
  }
}
