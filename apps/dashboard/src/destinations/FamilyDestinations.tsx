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
import { familyName, type Family } from '../families.ts';
import { useAction } from '../hooks/use-action.ts';
import {
  addDestination,
  changeDestination,
  retireDestination,
} from '../owner-actions/actions.ts';
import { AddressForm } from './AddressForm.tsx';
import type { CheckedDestination } from './check-destinations.ts';
import { DestinationAddress } from './DestinationAddress.tsx';

const FAMILY_MARK: Readonly<Record<Family, string>> = {
  eip155: 'Ethereum',
  solana: 'Solana',
  sui: 'Sui',
};

export interface FamilyDestinationsProps {
  readonly family: Family;
  readonly active: CheckedDestination | undefined;
  readonly onSaved: (message: string) => void;
  readonly onRetired: (retired: RetiredDestination) => void;
}

export function FamilyDestinations({
  family,
  active,
  onSaved,
  onRetired,
}: FamilyDestinationsProps): ReactElement {
  const { isOwner } = useAccount();
  const [isSetting, setIsSetting] = useState(false);
  const name = familyName(family);
  const save = useSaveDestination((message) => {
    setIsSetting(false);
    onSaved(message);
  });
  const current = active;

  return (
    <section aria-label={`${name} destination`}>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2.5">
            <ChainMark network={FAMILY_MARK[family]} className="size-6" />
            <span>{name}</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="gap-5">
          {current === undefined ? (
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
                      {`Set ${name} address`}
                    </Button>
                  </div>
                  {isSetting ? (
                    <div className="rounded-xl border bg-muted p-4">
                      <AddressForm
                        label={`New ${name} address`}
                        submitLabel="Set it with one signature"
                        onSubmit={(address) =>
                          save(
                            addDestination({ family, address }),
                            `Your ${name} address is saved. You can create payments that pay it now.`,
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
              <DestinationAddress {...current} label={`Your ${name} address`} />
              {isOwner ? (
                <OwnerControls
                  family={family}
                  destination={current.destination}
                  onChange={(address) =>
                    save(
                      changeDestination({ family, address }, idAndAddress(current.destination)),
                      `Your ${name} address is changed. The previous one stays in the history.`,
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

type SetDestination = ReturnType<typeof addDestination | typeof changeDestination>;

function useSaveDestination(
  onSaved: (message: string) => void,
): (action: SetDestination, message: string) => Promise<void> {
  const { client, reload, signAsOwner } = useAccount();
  return async (action, message) => {
    const signature = await signAsOwner(action);
    if (signature === undefined) return;
    await client.post('/v2/destinations', { body: { ...action.params, ...signature } });
    onSaved(message);
    await reload();
  };
}

function idAndAddress({ id, destination }: Destination): { id: string; address: string } {
  return { id, address: addressOf(destination) };
}

interface OwnerControlsProps {
  readonly family: Family;
  readonly destination: Destination;
  readonly onChange: (address: string) => Promise<void>;
  readonly onRetired: (retired: RetiredDestination) => void;
}

function OwnerControls({
  family,
  destination,
  onChange,
  onRetired,
}: OwnerControlsProps): ReactElement {
  const { client, reload, signAsOwner } = useAccount();
  const [isChanging, setIsChanging] = useState(false);
  const retire = useAction(async () => {
    const signature = await signAsOwner(
      retireDestination({ family, ...idAndAddress(destination) }),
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
          question="Retire this address?"
          confirmLabel="Retire it"
          busy={retire.busy}
          onConfirm={retire.run}
        >
          <p>
            No new payment can use it. Payments you already shared still pay this address everywhere,
            including pay.zkpay.cc, because the address is part of the link. zkpay never pauses or
            stops payments to a link it has issued, so you are responsible for which links you share.
            If this address is compromised, stop sharing these links.
          </p>
        </AskFirst>
      </div>
      {isChanging ? (
        <div className="flex flex-col gap-3 rounded-xl border bg-muted p-4">
          <p className="text-xs text-muted-foreground">
            New payments go to this address right away. Links and payment channels you already shared
            keep paying the old address and keep working without any code change.
          </p>
          <AddressForm
            label={`New ${familyName(family)} address`}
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
