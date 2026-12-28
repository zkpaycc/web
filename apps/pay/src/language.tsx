import {
  englishMessages,
  loadMessages,
  localeDirection,
  resolveLocale,
  type Messages,
  type PayMessages,
  type SupportedLocale,
} from '@zkpay/i18n';
import { readSetting, saveSetting } from '@zkpay/ui/lib/settings';
import { UiProvider } from '@zkpay/ui/components/ui-provider';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

const LOCALE_KEY = 'zkpay.locale';

export interface LoadedLanguage {
  readonly locale: SupportedLocale;
  readonly messages: Messages;
}

export const ENGLISH: LoadedLanguage = { locale: 'en', messages: englishMessages };

export interface Language {
  readonly locale: SupportedLocale;
  readonly text: PayMessages;
}

interface LanguageChoice extends Language {
  readonly choose: (locale: SupportedLocale) => void;
  readonly hasFailed: boolean;
}

const LanguageContext = createContext<LanguageChoice | null>(null);

export async function readSavedLanguage(): Promise<LoadedLanguage> {
  const locale = resolveLocale({ saved: readSetting(LOCALE_KEY), browserLocales: navigator.languages });
  try {
    return { locale, messages: await loadMessages(locale) };
  } catch {
    return ENGLISH;
  }
}

interface LanguageProviderProps {
  readonly initial: LoadedLanguage;
  readonly navigate: (href: string) => void;
  readonly children: ReactNode;
}

export function LanguageProvider({ initial, navigate, children }: LanguageProviderProps) {
  const [{ locale, messages }, setLanguage] = useState(initial);
  const [hasFailed, setHasFailed] = useState(false);
  const requestId = useRef(0);
  const direction = localeDirection(locale);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = direction;
  }, [locale, direction]);

  const choice = useMemo((): LanguageChoice => {
    const choose = async (chosen: SupportedLocale): Promise<void> => {
      const nextRequest = ++requestId.current;
      setHasFailed(false);
      try {
        const loaded = await loadMessages(chosen);
        if (nextRequest !== requestId.current) return;
        setLanguage({ locale: chosen, messages: loaded });
        saveSetting(LOCALE_KEY, chosen);
      } catch {
        if (nextRequest !== requestId.current) return;
        setHasFailed(true);
      }
    };
    return {
      locale,
      text: messages.pay,
      choose: (chosen) => void choose(chosen),
      hasFailed,
    };
  }, [locale, messages, hasFailed]);

  return (
    <LanguageContext value={choice}>
      <UiProvider strings={messages.ui} direction={direction} navigate={navigate}>
        {children}
      </UiProvider>
    </LanguageContext>
  );
}

export function useLanguage(): LanguageChoice {
  const language = useContext(LanguageContext);
  if (language === null) throw new Error('This component needs a <LanguageProvider> around it');
  return language;
}

export const useText = (): PayMessages => useLanguage().text;

export function usePageTitle(page: string): void {
  const text = useText();
  useEffect(() => {
    document.title = text.pages.title(page);
  }, [text, page]);
}
