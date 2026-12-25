export const THEMES = ['system', 'light', 'dark'] as const;
export const TEXT_SIZES = [100, 125, 150] as const;

export interface DisplaySettings {
  readonly theme: (typeof THEMES)[number];
  readonly textSize: (typeof TEXT_SIZES)[number];
  readonly moreContrast: boolean;
}

const THEME_KEY = 'zkpay.theme';
const TEXT_SIZE_KEY = 'zkpay.text-size';
const CONTRAST_KEY = 'zkpay.contrast';

/** A browser that blocks storage throws here. The settings then last as long as the page. */
export function readSetting(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function saveSetting(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    return;
  }
}

export function readDisplaySettings(): DisplaySettings {
  const theme = readSetting(THEME_KEY);
  const textSize = Number(readSetting(TEXT_SIZE_KEY));
  return {
    theme: THEMES.find((known) => known === theme) ?? 'system',
    textSize: TEXT_SIZES.find((known) => known === textSize) ?? 100,
    moreContrast: readSetting(CONTRAST_KEY) === 'more',
  };
}

export function saveDisplaySettings({ theme, textSize, moreContrast }: DisplaySettings): void {
  saveSetting(THEME_KEY, theme === 'system' ? null : theme);
  saveSetting(TEXT_SIZE_KEY, textSize === 100 ? null : String(textSize));
  saveSetting(CONTRAST_KEY, moreContrast ? 'more' : null);
}

/** `globals.css` reads these attributes. Without one, the settings of the system and the browser decide. */
export function applyDisplaySettings({ theme, textSize, moreContrast }: DisplaySettings): void {
  const { dataset } = document.documentElement;
  if (theme === 'system') delete dataset['theme'];
  else dataset['theme'] = theme;
  if (textSize === 100) delete dataset['textSize'];
  else dataset['textSize'] = String(textSize);
  if (moreContrast) dataset['contrast'] = 'more';
  else delete dataset['contrast'];
}
