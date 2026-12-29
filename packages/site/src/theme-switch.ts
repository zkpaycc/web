import { applyDisplaySettings, readDisplaySettings, saveDisplaySettings } from '@zkpay/ui/lib/display-settings';

function isDark(): boolean {
  const { theme } = readDisplaySettings();
  return theme === 'system' ? matchMedia('(prefers-color-scheme: dark)').matches : theme === 'dark';
}

/** Draws the page in the theme that the reader chose, and makes every `ThemeButton` change it. */
export function listenForThemeSwitch(): void {
  applyDisplaySettings(readDisplaySettings());

  document.addEventListener('click', ({ target }) => {
    if (!(target instanceof Element) || target.closest('[data-slot="theme-button"]') === null) return;
    const settings = { ...readDisplaySettings(), theme: isDark() ? 'light' : 'dark' } as const;
    saveDisplaySettings(settings);
    applyDisplaySettings(settings);
  });
}
