import { WalletIcon } from 'lucide-react';
import type { BrowserWallet } from './browser-wallets.ts';

export function WalletLogo({ wallet: { icon } }: { readonly wallet: BrowserWallet }) {
  return icon === undefined ? <WalletIcon className="size-5" /> : <img src={icon} alt="" className="size-5 rounded-sm" />;
}
