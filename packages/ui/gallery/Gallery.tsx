import { loadMessages, uiEn } from '@zkpay/i18n';
import { AppFooter } from '@zkpay/ui/components/app-footer';
import { DisplaySettings } from '@zkpay/ui/components/display-settings';
import { SkipLink } from '@zkpay/ui/components/skip-link';
import { UiProvider } from '@zkpay/ui/components/ui-provider';
import { ZkpayLogo } from '@zkpay/ui/brand/logo';
import { useState } from 'react';
import {
  Alerts,
  Badges,
  Buttons,
  Cards,
  Form,
  Marks,
  Overlays,
  Payment,
  Payments,
  Stop,
  Texts,
} from './sections.tsx';

const { ui: uiAr } = await loadMessages('ar');
const LANGUAGES = { en: { strings: uiEn, direction: 'ltr' }, ar: { strings: uiAr, direction: 'rtl' } } as const;

export function Gallery() {
  const [locale, setLocale] = useState<keyof typeof LANGUAGES>('en');
  const [event, setEvent] = useState('Nothing yet');
  const { strings, direction } = LANGUAGES[locale];
  document.documentElement.dir = direction;
  document.documentElement.lang = locale;
  return (
    <UiProvider
      strings={strings}
      direction={direction}
      navigate={(href) => {
        setEvent(`Opened ${href}`);
      }}
    >
      <SkipLink />
      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
        <ZkpayLogo />
        <DisplaySettings
          language={{
            current: locale,
            onChange: setLocale,
            choices: [
              { value: 'en', label: 'English' },
              { value: 'ar', label: 'العربية' },
            ],
          }}
        />
      </header>
      <main id="main-content" className="mx-auto flex max-w-5xl flex-col gap-10 px-4 py-10 sm:px-6">
        <h1 className="text-2xl font-semibold">Gallery</h1>
        <output className="text-sm text-muted-foreground">{event}</output>
        <Buttons />
        <Badges />
        <Alerts />
        <Cards />
        <Form
          onSent={() => {
            setEvent('Form sent');
          }}
        />
        <Payments />
        <Texts />
        <Marks />
        <Payment />
        <Stop />
        <Overlays />
      </main>
      <AppFooter />
    </UiProvider>
  );
}
