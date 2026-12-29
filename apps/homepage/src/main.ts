import { listenForCopies } from '@zkpay/site/copy-code';
import { closeMenuOnWideScreens } from '@zkpay/site/menu';
import { followSections } from '@zkpay/site/section-in-view';
import { listenForThemeSwitch } from '@zkpay/site/theme-switch';

listenForThemeSwitch();
listenForCopies();
closeMenuOnWideScreens();
followSections();

const demo = document.getElementById('live-demo');
if (demo !== null) {
  void import('./demo/mount-demo.tsx').then(({ mountDemo }) => {
    mountDemo(demo);
  });
}
