import type { Network } from '@zkpay/registry';
import { ChainMark } from '@zkpay/ui/brand/chain-mark';
import { Button } from '@zkpay/ui/components/button';
import { Card, CardContent, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { PencilIcon, PlusIcon } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useAccount } from '../account/account.ts';
import { addressOf } from '../accounts.ts';
import type { Destination, RetiredDestination } from '../api/types.ts';
import { AskFirst } from '../components/AskFirst.tsx';
import { ErrorNotice } from '../components/ErrorNotice.tsx';
import { isFamily, type Family } from '../families.ts';
import { useAction } from '../hooks/use-action.ts';
import { retireDestination, setDestinations } from '../owner-actions/actions.ts';
import { AddressForm } from './AddressForm.tsx';
import type { CheckedDestination } from './check-destinations.ts';
import { DestinationAddress } from './DestinationAddress.tsx';

export interface NetworkDestinationProps {
  readonly network: Network;
  readonly active: CheckedDestination | undefined;
  readonly onSaved: (message: string) => void;
  readonly onRetired: (retired: RetiredDestination) => void;
}

export function NetworkDestination({
  network,
  active,
  onSaved,
  onRetired,
}: NetworkDestinationProps): ReactElement {
  const { isOwner } = useAccount();
  const [isSetting, setIsSetting] = useState(false);
  const save = useSaveNetworkDestination(() => {
    setIsSetting(false);
  }, onSaved);
  const family = isFamily(network.family) ? network.family : 'eip155';

  return (
    <section aria-label={`${network.name} destination`}>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2.5">
            <ChainMark network={network.name} className="size-6" />
            <span>{network.name}</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="gap-5">
          {active === undefined ? (
            <>
              <p className="text-sm text-muted-foreground">No active address.</p>
              {isOwner ? (
                <div className="flex flex-col gap-3 border-t pt-4">
                  <div>
                    <Button
                      variant="outline"
                      size="sm"
                      aria-expanded={isSetting}
                      onClick={() => {
                        setIsSetting((open) => !open);
                      }}
                    >
                      <PlusIcon />
                      {`Set ${network.name} address`}
                    </Button>
                  </div>
                  {isSetting ? (
                    <div className="rounded-xl border bg-muted p-4">
                      <AddressForm
                        label={`New ${network.name} address`}
                        submitLabel="Set it with one signature"
                        onSubmit={(address) =>
                          save(
                            {
                              family,
                              network,
                              address,
                              replacedAddress: null,
                            },
                            `Your ${network.name} address is saved. You can create payments on ${network.name} now.`,
                          )
                        }
                      />
                    </div>
                  ) : null}
                </div>
              ) : null}
            </>
          ) : (
            <div className="flex flex-col gap-3">
              <DestinationAddress {...active} label={`Your ${network.name} address`} />
              {isOwner ? (
                <SingleOwnerControls
                  family={family}
                  network={network}
                  destination={active.destination}
                  onChange={(address) =>
                    save(
                      {
                        family,
                        network,
                        address,
                        replacedAddress: addressOf(active.destination.destination),
                      },
                      `Your ${network.name} address is changed. The previous one stays in the history.`,
                    )
                  }
                  onRetired={onRetired}
                />
              ) : null}
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  );
}

interface SaveInput {
  readonly family: Family;
  readonly network: Network;
  readonly address: string;
  readonly replacedAddress: string | null;
}

function useSaveNetworkDestination(
  onDone: () => void,
  onSaved: (message: string) => void,
): (input: SaveInput, message: string) => Promise<void> {
  const { client, reload, signAsOwner } = useAccount();
  return async ({ family, network, address, replacedAddress }, message) => {
    const action = setDestinations({
      family,
      livemode: !network.testnet,
      address,
      targets: [
        {
          network: network.caip2,
          networkName: network.name,
          replacedAddress,
        },
      ],
    });
    const signature = await signAsOwner(action);
    if (signature === undefined) return;
    await client.post('/v2/destinations', { body: { ...action.params, ...signature } });
    onDone();
    onSaved(message);
    await reload();
  };
}

export interface SingleOwnerControlsProps {
  readonly family: Family;
  readonly network: Network;
  readonly destination: Destination;
  readonly onChange: (address: string) => Promise<void>;
  readonly onRetired: (retired: RetiredDestination) => void;
}

export function SingleOwnerControls({
  family,
  network,
  destination,
  onChange,
  onRetired,
}: SingleOwnerControlsProps): ReactElement {
  const { client, reload, signAsOwner } = useAccount();
  const [isChanging, setIsChanging] = useState(false);
  const retire = useAction(async () => {
    const signature = await signAsOwner(
      retireDestination({
        id: destination.id,
        family,
        network: network.caip2,
        networkName: network.name,
        livemode: !network.testnet,
        address: addressOf(destination.destination),
      }),
    );
    if (signature === undefined) return;
    onRetired(
      await client.post('/v2/destinations/{id}/retire', {
        path: { id: destination.id },
        body: signature,
      }),
    );
    await reload();
  });
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          aria-expanded={isChanging}
          onClick={() => {
            setIsChanging((open) => !open);
          }}
        >
          <PencilIcon />
          Change this address
        </Button>
        <AskFirst
          label="Retire"
          question={`Retire this ${network.name} address?`}
          confirmLabel="Retire it"
          busy={retire.busy}
          onConfirm={retire.run}
        >
          <p>
            No new payment on {network.name} can use it. Payments you already shared still pay this
            address everywhere, including pay.zkpay.cc, because the address is part of the link.
            zkpay never pauses or stops payments to a link it has issued, so you are responsible for
            which links you share. If this address is compromised, stop sharing these links.
          </p>
        </AskFirst>
      </div>
      {isChanging ? (
        <div className="flex flex-col gap-3 rounded-xl border bg-muted p-4">
          <p className="text-xs text-muted-foreground">
            New payments on {network.name} go to this address right away. Links and payment channels
            you already shared keep paying the old address and keep working without any code change.
          </p>
          <AddressForm
            label={`New ${network.name} address`}
            submitLabel="Change it with one signature"
            onSubmit={async (address) => {
              await onChange(address);
              setIsChanging(false);
            }}
          />
        </div>
      ) : null}
      <ErrorNotice message={retire.error} />
    </div>
  );
}
