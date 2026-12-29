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

const endpoints = findEndpoints(window.location);

export function LiveDemo({ networks }: { readonly networks: readonly [DemoNetwork, ...DemoNetwork[]] }) {
  const [scene, setScene] = useState<Scene>(window.location.hash === '#channel' ? 'channel' : 'shop');
  const wallet = useWallet(networks);
  const SceneDemo = scene === 'shop' ? ShopDemo : ChannelDemo;
  return (
    <div className="flex flex-col gap-6">
      <div className="max-w-md">
        <SegmentedField label="What do you want to try?" value={scene} choices={SCENES} onValueChange={setScene} />
      </div>
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[3fr_2fr]">
        <SceneDemo endpoints={endpoints} wallet={wallet} />
      </div>
    </div>
  );
}
