// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { englishMessages, type Messages, type SupportedLocale } from '@zkpay/i18n';
import { describe, expect, it, vi } from 'vitest';

const arabicPending = Promise.withResolvers<Messages>();

vi.mock('@zkpay/i18n', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@zkpay/i18n')>();
  return {
    ...actual,
    loadMessages: (locale: SupportedLocale) =>
      locale === 'ar' ? arabicPending.promise : Promise.resolve(actual.englishMessages),
  };
});

import { ENGLISH, LanguageProvider, useLanguage } from './language.tsx';

function Switcher() {
  const { locale, choose } = useLanguage();
  return (
    <div>
      <span data-testid="locale">{locale}</span>
      <button
        type="button"
        onClick={() => {
          choose('ar');
        }}
      >
        Arabic
      </button>
      <button
        type="button"
        onClick={() => {
          choose('en');
        }}
      >
        English
      </button>
    </div>
  );
}

describe('LanguageProvider', () => {
  it('ignores a slower earlier language choice when a newer choice has already won', async () => {
    render(
      <LanguageProvider initial={ENGLISH} navigate={() => undefined}>
        <Switcher />
      </LanguageProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Arabic' }));
    fireEvent.click(screen.getByRole('button', { name: 'English' }));

    await waitFor(() => {
      expect(screen.getByTestId('locale').textContent).toBe('en');
    });

    arabicPending.resolve(englishMessages);
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(screen.getByTestId('locale').textContent).toBe('en');
    expect(document.documentElement.lang).toBe('en');
  });
});
