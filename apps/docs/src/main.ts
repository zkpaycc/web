import { listenForCopies } from '@zkpay/site/copy-code';
import { closeMenuOnWideScreens } from '@zkpay/site/menu';
import { followSections } from '@zkpay/site/section-in-view';

listenForCopies();
closeMenuOnWideScreens();
followSections();

const apiReference = document.getElementById('api-reference');
if (apiReference !== null) {
  const { mountApiReference } = await import('./mount-api-reference.tsx');
  mountApiReference(apiReference);
}
