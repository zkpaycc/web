import { LoaderCircleIcon } from 'lucide-react';
import { useEffect } from 'react';
import { StatusCard } from '../components/StatusCard.tsx';
import { usePageTitle, useText } from '../language.tsx';

/**
 * `@zkpay/checkout` opens its popup here while the shop still creates the payment, and then goes on
 * to it. Under `Cross-Origin-Opener-Policy: same-origin` the shop can't reach its popup. It hears
 * nothing from here then, and redirects its own page instead.
 */
function tellShop(): void {
  const shop = window.opener as Window | null;
  if (shop === null) window.close();
  // Any page may hear this, because it says nothing about a payment.
  else shop.postMessage({ type: 'zkpay:checkout:opening' }, '*');
}

export function OpeningScreen({ isPopup }: { readonly isPopup: boolean }) {
  const { opening: text } = useText();
  usePageTitle(text.heading);
  useEffect(() => {
    if (isPopup) tellShop();
  }, [isPopup]);
  return (
    <StatusCard
      look={{ variant: 'default', Icon: LoaderCircleIcon }}
      isActive
      heading={text.heading}
      lines={[text.next, text.stuck]}
    />
  );
}
