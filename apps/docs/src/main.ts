import { addCopyButtons } from '@zkpay/site/copy-buttons';
import { closeMenuOnWideScreens } from '@zkpay/site/menu';

addCopyButtons(document);
closeMenuOnWideScreens();

const apiReference = document.getElementById('api-reference');
if (apiReference !== null) {
  const { mountApiReference } = await import('./mount-api-reference.tsx');
  mountApiReference(apiReference);
}
