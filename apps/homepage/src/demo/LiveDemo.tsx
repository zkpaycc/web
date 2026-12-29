import { SegmentedField } from '@zkpay/ui/components/choice-field';
import { useState } from 'react';
import { ChannelDemo } from './ChannelDemo.tsx';
import { ShopDemo } from './ShopDemo.tsx';
import { findEndpoints, type DemoNetwork } from './settings.ts';
import { useWallet } from './use-wallet.tsx';

const SCENES = [
  { value: 'shop', label: 'One-time payment' },
  { value: 'channel', label: 'Payment channel' },
] as const;

type Scene = (typeof SCENES)[number]['value'];

const SCENE_CLASSES = 'grid grid-cols-1 items-start gap-6 *:data-[slot=card]:rounded-3xl lg:grid-cols-[3fr_2fr]';

const endpoints = findEndpoints(window.location);

export function LiveDemo({ networks }: { readonly networks: readonly [DemoNetwork, ...DemoNetwork[]] }) {
  const [scene, setScene] = useState<Scene>(window.location.hash === '#channel' ? 'channel' : 'shop');
  const wallet = useWallet(networks);
  return (
    <div className="flex flex-col gap-6">
      <div className="max-w-md">
        <SegmentedField label="What do you want to try?" value={scene} choices={SCENES} onValueChange={setScene} />
      </div>
      <div hidden={scene !== 'shop'} className={SCENE_CLASSES}>
        <ShopDemo endpoints={endpoints} wallet={wallet} />
      </div>
      <div hidden={scene !== 'channel'} className={SCENE_CLASSES}>
        <ChannelDemo endpoints={endpoints} wallet={wallet} />
      </div>
    </div>
  );
}
