import { SUPPORTED_LOCALES, type SupportedLocale } from '@zkpay/i18n';
import { DisplaySettings } from '@zkpay/ui/components/display-settings';
import { useLanguage } from '../language.tsx';

/** Each in its own words, for a reader who doesn't know the language of the page. */
const LANGUAGE_NAMES: Readonly<Record<SupportedLocale, string>> = { en: 'English', ar: 'العربية' };

export default function Settings() {
  const { locale, choose, hasFailed, text } = useLanguage();
  return (
    <DisplaySettings
      language={{
        current: locale,
        choices: SUPPORTED_LOCALES.map((value) => ({ value, label: LANGUAGE_NAMES[value] })),
        onChange: choose,
        problem: hasFailed ? text.pages.languageFailed : undefined,
      }}
    />
  );
}
