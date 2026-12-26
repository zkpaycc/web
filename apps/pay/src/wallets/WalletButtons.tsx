import { Button } from '@zkpay/ui/components/button';
import { WalletIcon } from 'lucide-react';
import { useId } from 'react';
import { useText } from '../language.tsx';
import type { BrowserWallet } from './browser-wallets.ts';

function WalletLogo({ wallet: { icon } }: { readonly wallet: BrowserWallet }) {
  return icon === undefined ? <WalletIcon className="size-5" /> : <img src={icon} alt="" className="size-5 rounded-sm" />;
}

interface WalletButtonsProps {
  readonly wallets: readonly BrowserWallet[];
  readonly actionOf: (wallet: BrowserWallet) => string;
  readonly isDisabled?: boolean;
  readonly busy: BrowserWallet | undefined;
  readonly onChoose: (wallet: BrowserWallet) => void;
}

export function WalletButtons({ wallets, actionOf, isDisabled = false, busy, onChoose }: WalletButtonsProps) {
  const { wallet: text } = useText();
  const othersId = useId();
  const [main, ...others] = wallets;
  if (main === undefined) return null;

  const stateOf = (wallet: BrowserWallet) => ({
    disabled: isDisabled || (busy !== undefined && busy.id !== wallet.id),
    busy: busy?.id === wallet.id,
    onClick: () => {
      onChoose(wallet);
    },
  });
  return (
    <>
      <Button size="lg" className="w-full" {...stateOf(main)}>
        {busy?.id === main.id ? null : <WalletLogo wallet={main} />}
        {actionOf(main)}
      </Button>
      {others.length === 0 ? null : (
        <div role="group" aria-labelledby={othersId} className="flex flex-col gap-2">
          <p id={othersId} className="text-sm text-muted-foreground">
            {text.others}
          </p>
          <div className="flex flex-wrap gap-2">
            {others.map((wallet) => (
              <Button key={wallet.id} variant="outline" aria-label={actionOf(wallet)} {...stateOf(wallet)}>
                {busy?.id === wallet.id ? null : <WalletLogo wallet={wallet} />}
                <span className="min-w-0 truncate">{wallet.name}</span>
              </Button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
