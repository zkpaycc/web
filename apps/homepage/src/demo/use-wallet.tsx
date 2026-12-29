import { SelectField } from '@zkpay/ui/components/select-field';
import { TEXT_LINK_CLASSES } from '@zkpay/ui/components/link';
import { TextField } from '@zkpay/ui/components/text-field';
import { suggestedFirst } from '@zkpay/ui/lib/suggested-networks';
import { useState, type ReactNode } from 'react';
import { DOCS_URL } from '../links.ts';
import type { Receiver } from './payments.ts';
import { COIN, type DemoNetwork } from './settings.ts';

export interface Wallet extends Receiver {
  readonly networkField: ReactNode;
  readonly addressField: ReactNode;
}

export function useWallet(networks: readonly [DemoNetwork, ...DemoNetwork[]]): Wallet {
  const [network, setNetwork] = useState(suggestedFirst(networks)[0] ?? networks[0]);
  const [address, setAddress] = useState('');

  const networkField = (
    <div className="flex flex-col gap-2">
      <SelectField
        label="Network"
        value={network.caip2}
        options={networks.map(({ caip2, name }) => ({ value: caip2, label: `${name} (${COIN})` }))}
        onValueChange={(caip2) => {
          setNetwork(networks.find((candidate) => candidate.caip2 === caip2) ?? network);
          setAddress('');
        }}
      />
      <p className="text-sm text-muted-foreground">
        You pay from your own wallet.{' '}
        <a className={TEXT_LINK_CLASSES} href={`${DOCS_URL}/testing#get-test-coins`}>
          Get free test {COIN}
        </a>
      </p>
    </div>
  );
  const addressField = (
    <TextField
      kind="code"
      label="Wallet of the shop"
      value={address}
      onValueChange={setAddress}
      placeholder={network.exampleWallet}
      hint="Enter an address of yours to get the coins back. Otherwise they go to this example address."
    />
  );
  return {
    network,
    address: address.trim() === '' ? network.exampleWallet : address.trim(),
    networkField,
    addressField,
  };
}
