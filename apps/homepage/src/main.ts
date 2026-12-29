import { openZkpayCheckout } from '@zkpay/checkout';
import { listenForCopies } from '@zkpay/site/copy-code';
import { closeMenuOnWideScreens } from '@zkpay/site/menu';
import { followSections } from '@zkpay/site/section-in-view';

listenForCopies();
closeMenuOnWideScreens();
followSections();

for (const link of document.querySelectorAll<HTMLAnchorElement>('[data-try-popup]')) {
  link.addEventListener('click', (event) => {
    const url = link.dataset['tryPopup'];
    if (url === undefined) return;
    event.preventDefault();
    openZkpayCheckout({ checkoutUrl: url });
  });
}

if (document.getElementById('live-demo') !== null) {
  void import('./demo/mount-demo.tsx');
}
