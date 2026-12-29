import { SelectField } from '@zkpay/ui/components/select-field';
import { TEXT_LINK_CLASSES } from '@zkpay/ui/components/link';
import { TextField } from '@zkpay/ui/components/text-field';
import { useState, type ReactNode } from 'react';
import { DOCS_URL } from '../links.ts';
import { COIN, type DemoNetwork } from './settings.ts';

export interface Wallet {
  readonly network: DemoNetwork;
  readonly address: string;
  readonly networkField: ReactNode;
  readonly addressField: ReactNode;
}

/** Where the shop gets paid. Both examples ask for it in the same way. */
export function useWallet(networks: readonly [DemoNetwork, ...DemoNetwork[]]): Wallet {
  const [network, setNetwork] = useState(networks.find(({ name }) => name === 'Base Sepolia') ?? networks[0]);
  const [address, setAddress] = useState('');

  const networkField = (
    <div className="flex flex-col gap-2">
      <SelectField
        label="Network"
        value={network.id}
        options={networks.map(({ id, name }) => ({ value: id, label: `${name} (${COIN})` }))}
        onValueChange={(id) => {
          setNetwork(networks.find((candidate) => candidate.id === id) ?? network);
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
