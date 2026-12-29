import { listenForCopies } from '@zkpay/site/copy-code';
import { closeMenuOnWideScreens } from '@zkpay/site/menu';
import { followSections } from '@zkpay/site/section-in-view';

listenForCopies();
closeMenuOnWideScreens();
followSections();

if (document.getElementById('live-demo') !== null) {
  void import('./demo/mount-demo.tsx');
}
