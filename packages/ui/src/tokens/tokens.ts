import { computeOnAccent } from './contrast.ts';

/**
 * Semantic and trust design tokens across light, dark, and high-contrast themes (`DS-01`, `D-172`).
 * Every color is `#rrggbb` sRGB so automated WCAG contrast checks verify exact rendered colors.
 */

export interface ThemeTokens {
  readonly bg: string;
  readonly surface: string;
  readonly surfaceRaised: string;
  readonly text: string;
  readonly textMuted: string;
  readonly border: string;
  readonly borderStrong: string;
  readonly accent: string;
  readonly onAccent: string;
  readonly focus: string;
  readonly success: string;
  readonly warning: string;
  readonly danger: string;
  readonly info: string;
  readonly successBg: string;
  readonly warningBg: string;
  readonly dangerBg: string;
  readonly infoBg: string;
  readonly markBg: string;
  readonly markLine: string;
  readonly logoBg: string;
  readonly qrFg: string;
  readonly qrBg: string;
  // Fixed trust surface tokens (`data-surface="trust"`)
  readonly trustBg: string;
  readonly trustText: string;
  readonly trustBorder: string;
  readonly trustVerified: string;
  readonly trustUnverified: string;
  readonly trustStopBg: string;
  readonly trustStopText: string;
  readonly trustBandBg: string;
  readonly trustBandText: string;
}

export const BREAKPOINTS = Object.freeze({
  sm: '640px',
  md: '768px',
  lg: '1024px',
} as const);

const LIGHT_ACCENT = '#1d4ed8';
const DARK_ACCENT = '#60a5fa';
const HIGH_CONTRAST_ACCENT = '#0037b3';

export const LIGHT_TOKENS: ThemeTokens = Object.freeze({
  bg: '#f8fafc',
  surface: '#ffffff',
  surfaceRaised: '#f1f5f9',
  text: '#0f172a',
  textMuted: '#475569',
  border: '#cbd5e1',
  borderStrong: '#64748b',
  accent: LIGHT_ACCENT,
  onAccent: computeOnAccent(LIGHT_ACCENT),
  focus: '#1d4ed8',
  success: '#15803d',
  warning: '#b45309',
  danger: '#b91c1c',
  info: '#0369a1',
  successBg: '#f0fdf4',
  warningBg: '#fffbeb',
  dangerBg: '#fef2f2',
  infoBg: '#f0f9ff',
  markBg: '#fef3c7',
  markLine: '#92400e',
  logoBg: '#f1f5f9',
  qrFg: '#0f172a',
  qrBg: '#ffffff',
  trustBg: '#f8fafc',
  trustText: '#0f172a',
  trustBorder: '#475569',
  trustVerified: '#15803d',
  trustUnverified: '#b45309',
  trustStopBg: '#b91c1c',
  trustStopText: '#ffffff',
  trustBandBg: '#e0f2fe',
  trustBandText: '#0c4a6e',
});

export const DARK_TOKENS: ThemeTokens = Object.freeze({
  bg: '#0b1120',
  surface: '#111827',
  surfaceRaised: '#1e293b',
  text: '#f8fafc',
  textMuted: '#cbd5e1',
  border: '#334155',
  borderStrong: '#94a3b8',
  accent: DARK_ACCENT,
  onAccent: computeOnAccent(DARK_ACCENT),
  focus: '#93c5fd',
  success: '#4ade80',
  warning: '#fbbf24',
  danger: '#f87171',
  info: '#38bdf8',
  successBg: '#052e16',
  warningBg: '#451a03',
  dangerBg: '#450a0a',
  infoBg: '#082f49',
  markBg: '#422006',
  markLine: '#f59e0b',
  logoBg: '#f8fafc',
  qrFg: '#0f172a',
  qrBg: '#ffffff',
  trustBg: '#0f172a',
  trustText: '#f8fafc',
  trustBorder: '#94a3b8',
  trustVerified: '#4ade80',
  trustUnverified: '#fbbf24',
  trustStopBg: '#dc2626',
  trustStopText: '#ffffff',
  trustBandBg: '#0c4a6e',
  trustBandText: '#e0f2fe',
});

export const HIGH_CONTRAST_TOKENS: ThemeTokens = Object.freeze({
  bg: '#ffffff',
  surface: '#ffffff',
  surfaceRaised: '#f1f5f9',
  text: '#000000',
  textMuted: '#1e293b',
  border: '#334155',
  borderStrong: '#000000',
  accent: HIGH_CONTRAST_ACCENT,
  onAccent: computeOnAccent(HIGH_CONTRAST_ACCENT),
  focus: '#000000',
  success: '#0b6623',
  warning: '#8a3c00',
  danger: '#9b0000',
  info: '#004b87',
  successBg: '#ecfdf5',
  warningBg: '#fefce8',
  dangerBg: '#fef2f2',
  infoBg: '#eff6ff',
  markBg: '#fde68a',
  markLine: '#78350f',
  logoBg: '#f8fafc',
  qrFg: '#000000',
  qrBg: '#ffffff',
  trustBg: '#ffffff',
  trustText: '#000000',
  trustBorder: '#000000',
  trustVerified: '#0b6623',
  trustUnverified: '#8a3c00',
  trustStopBg: '#9b0000',
  trustStopText: '#ffffff',
  trustBandBg: '#dbeafe',
  trustBandText: '#001e4d',
});

export const THEMES = Object.freeze({
  light: LIGHT_TOKENS,
  dark: DARK_TOKENS,
  highContrast: HIGH_CONTRAST_TOKENS,
} as const);
