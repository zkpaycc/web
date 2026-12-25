import '@zkpay/ui/styles.css';
import '@zkpay/site/styles.css';
import './docs.css';
import { addCopyButtons } from '@zkpay/site/copy-buttons';

addCopyButtons(document);

const apiReference = document.getElementById('api-reference');
if (apiReference !== null) {
  const { mountApiReference } = await import('./mount-api-reference.tsx');
  mountApiReference(apiReference);
}
