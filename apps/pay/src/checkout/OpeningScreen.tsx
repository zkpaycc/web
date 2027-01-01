import { LoaderCircleIcon } from 'lucide-react';
import { StatusCard } from '../components/StatusCard.tsx';
import { usePageTitle, useText } from '../language.tsx';

/** `@zkpay/checkout` opens its popup here while the shop still creates the payment, and then goes on to it. */
export function OpeningScreen() {
  const { opening: text } = useText();
  usePageTitle(text.heading);
  return (
    <StatusCard
      look={{ variant: 'default', Icon: LoaderCircleIcon }}
      isActive
      heading={text.heading}
      lines={[text.next, text.stuck]}
    />
  );
}
