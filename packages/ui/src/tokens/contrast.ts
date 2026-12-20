/**
 * WCAG 2.x relative luminance and contrast ratio calculator (`DS-01`).
 */

function parseHexChannel(hex: string, offset: number): number {
  return Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
}

function linearize(srgb: number): number {
  return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(hex: string): number {
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    throw new RangeError(`Expected #rrggbb sRGB hex color, got ${hex}`);
  }
  const r = linearize(parseHexChannel(clean, 0));
  const g = linearize(parseHexChannel(clean, 2));
  const b = linearize(parseHexChannel(clean, 4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Picks whichever of `#ffffff` or `#111111` has the higher WCAG contrast against `accentHex`.
 */
export function computeOnAccent(accentHex: string): '#ffffff' | '#111111' {
  return contrastRatio('#ffffff', accentHex) >= contrastRatio('#111111', accentHex)
    ? '#ffffff'
    : '#111111';
}
