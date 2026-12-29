import { readSetting, saveSetting } from '@zkpay/ui/lib/settings';

const LANGUAGE_KEY = 'zkpay.code-language';

function choose(language: string): void {
  for (const input of document.querySelectorAll<HTMLInputElement>('[data-tabs] input')) {
    if (input.value === language) input.checked = true;
  }
}

/** Shows every sample in the language that the reader chose last, on this page and on the next ones. */
export function rememberLanguage(): void {
  const chosen = readSetting(LANGUAGE_KEY);
  if (chosen !== null) choose(chosen);

  document.addEventListener('change', ({ target }) => {
    if (!(target instanceof HTMLInputElement) || target.closest('[data-tabs]') === null) return;
    const before = target.getBoundingClientRect().top;
    saveSetting(LANGUAGE_KEY, target.value);
    choose(target.value);
    window.scrollBy(0, target.getBoundingClientRect().top - before);
  });
}
