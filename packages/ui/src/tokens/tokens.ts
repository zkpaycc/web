import { computeOnAccent } from './contrast.ts';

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

const LIGHT_ACCENT = '#2563eb';
const DARK_ACCENT = '#60a5fa';
const HIGH_CONTRAST_ACCENT = '#0037b3';

export const LIGHT_TOKENS: ThemeTokens = Object.freeze({
  bg: '#f6f8fa',
  surface: '#ffffff',
  surfaceRaised: '#f1f5f9',
  text: '#090d16',
  textMuted: '#475569',
  border: '#e2e8f0',
  borderStrong: '#64748b',
  accent: LIGHT_ACCENT,
  onAccent: computeOnAccent(LIGHT_ACCENT),
  focus: '#2563eb',
  success: '#047857',
  warning: '#b45309',
  danger: '#b91c1c',
  info: '#0369a1',
  successBg: '#ecfdf5',
  warningBg: '#fffbeb',
  dangerBg: '#fef2f2',
  infoBg: '#f0f9ff',
  markBg: '#fef3c7',
  markLine: '#b45309',
  logoBg: '#f1f5f9',
  qrFg: '#090d16',
  qrBg: '#ffffff',
  trustBg: '#f8fafc',
  trustText: '#090d16',
  trustBorder: '#475569',
  trustVerified: '#047857',
  trustUnverified: '#b45309',
  trustStopBg: '#b91c1c',
  trustStopText: '#ffffff',
  trustBandBg: '#eff6ff',
  trustBandText: '#1e40af',
});

export const DARK_TOKENS: ThemeTokens = Object.freeze({
  bg: '#090b10',
  surface: '#11151f',
  surfaceRaised: '#192030',
  text: '#f8fafc',
  textMuted: '#b8c2d4',
  border: '#232c3d',
  borderStrong: '#8b95a8',
  accent: DARK_ACCENT,
  onAccent: computeOnAccent(DARK_ACCENT),
  focus: '#93c5fd',
  success: '#34d399',
  warning: '#fbbf24',
  danger: '#f87171',
  info: '#38bdf8',
  successBg: '#06281e',
  warningBg: '#2e1b05',
  dangerBg: '#310d11',
  infoBg: '#08243a',
  markBg: '#3b2506',
  markLine: '#fbbf24',
  logoBg: '#f8fafc',
  qrFg: '#090d16',
  qrBg: '#ffffff',
  trustBg: '#0d121d',
  trustText: '#f8fafc',
  trustBorder: '#8b95a8',
  trustVerified: '#34d399',
  trustUnverified: '#fbbf24',
  trustStopBg: '#dc2626',
  trustStopText: '#ffffff',
  trustBandBg: '#112545',
  trustBandText: '#dbeafe',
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
