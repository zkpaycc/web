import { Disclosure } from '@zkpay/ui';
import type { ReactElement } from 'react';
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

export interface FamilyDestinationsProps {
  readonly family: Family;
  readonly active: readonly CheckedDestination[];
  readonly onSaved: (message: string) => void;
  readonly onRetired: (retired: RetiredDestination) => void;
}

/** The addresses of one family, with what the owner can do to each. */
export function FamilyDestinations({
  family,
  active,
  onSaved,
  onRetired,
}: FamilyDestinationsProps): ReactElement {
  const { isOwner } = useAccount();
  const name = familyName(family);
  const save = useSaveDestination(onSaved);
  return (
    <section className="zk-stack" aria-label={`${name} addresses`}>
      <h2>{name}</h2>
      {active.length === 0 ? <p className="zk-field__hint">No active address.</p> : null}
      {active.map((checked) => (
        <div key={checked.destination.id} className="zk-stack zk-stack--sm">
          <DestinationAddress {...checked} label={`Your ${name} address`} />
          {isOwner ? (
            <OwnerControls
              family={family}
              destination={checked.destination}
              onChange={(address) =>
                save(
                  changeDestination({ family, address }, idAndAddress(checked.destination)),
                  `Your ${name} address is changed. New links pay the new one from now on.`,
                )
              }
              onRetired={onRetired}
            />
          ) : null}
        </div>
      ))}
      {isOwner ? (
        <Disclosure label={active.length === 0 ? `Add your ${name} address` : `Add another ${name} address`}>
          <AddressForm
            label={`New ${name} address`}
            submitLabel="Add it with one signature"
            onSubmit={(address) =>
              save(
                addDestination({ family, address }),
                active.length === 0
                  ? `Your ${name} address is saved. You can create links that pay it now.`
                  : `Your ${name} address is saved. While you have more than one, you choose for each link which one gets the money, and the API needs its name.`,
              )
            }
          />
        </Disclosure>
      ) : null}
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
    <>
      <Disclosure label="Change this address">
        <AddressForm
          label={`New ${familyName(family)} address`}
          submitLabel="Change it with one signature"
          onSubmit={onChange}
        />
      </Disclosure>
      <div>
        <AskFirst
          label="Retire"
          question="Retire this address?"
          confirmLabel="Retire it"
          busy={retire.busy}
          onConfirm={retire.run}
        >
          <p>
            No new link can use it. Links you already shared still pay this address everywhere,
            including pay.zkpay.cc, because the address is part of the link. zkpay never pauses or
            stops payments to a link it has issued, so you are responsible for which links you share.
            If this address is compromised, stop sharing these links.
          </p>
        </AskFirst>
      </div>
      <ErrorNotice message={retire.error} />
    </>
  );
}
