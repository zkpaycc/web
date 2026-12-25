import { useCallback, useEffect, useState } from 'react';

type Theme = 'light' | 'dark';

const STORAGE_KEY = 'zkpay.theme';

export interface ThemeSwitch {
  readonly isDark: boolean;
  readonly toggle: () => void;
}

/** Follows the system until a person picks a theme. */
export function useTheme(): ThemeSwitch {
  const [chosen, setChosen] = useState(storedTheme);
  const isDark = (chosen ?? systemTheme()) === 'dark';

  useEffect(() => {
    if (chosen !== undefined) document.documentElement.dataset['theme'] = chosen;
  }, [chosen]);

  const toggle = useCallback(() => {
    const next = isDark ? 'light' : 'dark';
    setChosen(next);
    storeTheme(next);
  }, [isDark]);

  return { isDark, toggle };
}

function systemTheme(): Theme {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function storedTheme(): Theme | undefined {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored === 'light' || stored === 'dark' ? stored : undefined;
  } catch {
    // A browser that blocks storage follows the system.
    return undefined;
  }
}

function storeTheme(theme: Theme): void {
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // The choice then lasts until the page is closed.
  }
}
