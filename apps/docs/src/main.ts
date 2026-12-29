import { rememberLanguage } from '@zkpay/site/code-language';
import { listenForCopies } from '@zkpay/site/copy-code';
import { closeMenuOnWideScreens } from '@zkpay/site/menu';
import { followSections } from '@zkpay/site/section-in-view';
import { listenForThemeSwitch } from '@zkpay/site/theme-switch';
import { listenForPageCopies } from './copy-page.ts';
import { listenForSearch } from './listen-for-search.ts';

listenForThemeSwitch();
rememberLanguage();
listenForCopies();
listenForPageCopies();
listenForSearch();
closeMenuOnWideScreens();
followSections();

const apiReference = document.getElementById('api-reference');
if (apiReference !== null) {
  void import('./mount-api-reference.tsx').then(({ mountApiReference }) => {
    mountApiReference(apiReference);
  });
}
