import type { SupportedLocale } from './locales.ts';
import { payEn, type PayMessages } from './pay.en.ts';
import { uiEn, type UiMessages } from './ui.en.ts';

export interface Messages {
  readonly ui: UiMessages;
  readonly pay: PayMessages;
}

export const englishMessages: Messages = { ui: uiEn, pay: payEn };

export async function loadMessages(locale: SupportedLocale): Promise<Messages> {
  if (locale === 'en') return englishMessages;
  const { arabicMessages } = await import('./messages.ar.ts');
  return arabicMessages;
}
