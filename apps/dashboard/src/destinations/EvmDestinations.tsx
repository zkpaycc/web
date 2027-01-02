import type { Network } from '@zkpay/registry';
import { validateDestination } from '@zkpay/sdk';
import { ChainMark } from '@zkpay/ui/brand/chain-mark';
import { Alert, AlertActions, AlertDescription } from '@zkpay/ui/components/alert';
import { Badge } from '@zkpay/ui/components/badge';
import { Button } from '@zkpay/ui/components/button';
import { Card, CardContent, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { CheckboxField } from '@zkpay/ui/components/checkbox-field';
import { AlertTriangleIcon, LayersIcon, PencilIcon, PlusIcon } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { useAccount } from '../account/account.ts';
import { addressOf } from '../accounts.ts';
import type { RetiredDestination } from '../api/types.ts';
import { useConfig } from '../config.ts';
import { isSameAddress, readAddress } from '../families.ts';
import { setDestinations } from '../owner-actions/actions.ts';
import { AddressForm } from './AddressForm.tsx';
import type { CheckedDestination } from './check-destinations.ts';
import { DestinationAddress } from './DestinationAddress.tsx';
import { SingleOwnerControls } from './NetworkDestination.tsx';

interface EvmContractMismatch {
  readonly withCode: readonly Network[];
  readonly withoutCode: readonly Network[];
}

export interface EvmDestinationsProps {
  readonly networks: readonly Network[];
  readonly active: readonly CheckedDestination[];
  readonly livemode: boolean;
  readonly onSaved: (message: string) => void;
  readonly onRetired: (retired: RetiredDestination) => void;
}

const LIST_FORMAT = new Intl.ListFormat('en-GB');

function listNames(networks: readonly Network[]): string {
  return LIST_FORMAT.format(networks.map(({ name }) => name));
}

export function EvmDestinations({
  networks,
  active,
  livemode,
  onSaved,
  onRetired,
}: EvmDestinationsProps): ReactElement {
  const { client, isOwner, reload, signAsOwner } = useAccount();
  const { registry } = useConfig();
  const [separate, setSeparate] = useState(false);
  const [editingBatch, setEditingBatch] = useState(false);
  const [batchAddress, setBatchAddress] = useState('');
  const [selected, setSelected] = useState<readonly string[]>(() => networks.map((n) => n.caip2));
  const [mismatch, setMismatch] = useState<EvmContractMismatch | null>(null);

  const byNetwork = useMemo(
    () => new Map(active.map((item) => [item.destination.network, item])),
    [active],
  );
  const allCovered = networks.length > 0 && networks.every((n) => byNetwork.has(n.caip2));
  const firstActive = active[0];
  const firstAddress = firstActive ? addressOf(firstActive.destination.destination) : undefined;
  const sameAddress =
    allCovered &&
    firstAddress !== undefined &&
    active.every((item) =>
      isSameAddress('eip155', addressOf(item.destination.destination), firstAddress),
    );
  const showUnified = sameAddress && !separate;
  const showEmpty = active.length === 0 && !separate;
  const selectedNetworks = useMemo(
    () => networks.filter((n) => selected.includes(n.caip2)),
    [networks, selected],
  );

  useEffect(() => {
    if (!editingBatch || selectedNetworks.length < 2) {
      setMismatch(null);
      return;
    }
    let canonical: string;
    try {
      canonical = readAddress('eip155', batchAddress);
    } catch {
      setMismatch(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      void validateDestination(
        selectedNetworks.map((n) => n.caip2),
        canonical,
        { snapshot: registry },
      )
        .then((result) => {
          if (cancelled) return;
          const hasMismatch = result.warnings.some(
            (warning) => warning.code === 'smart_contract_network_mismatch',
          );
          if (!hasMismatch) {
            setMismatch(null);
            return;
          }
          const byId = new Map(selectedNetworks.map((n) => [n.caip2, n]));
          const withCode = result.results
            .filter((entry) => entry.check.status !== 'unchecked' && entry.check.accountKind === 'contract')
            .flatMap((entry) => byId.get(entry.network) ?? []);
          const withoutCode = result.results
            .filter(
              (entry) =>
                entry.check.status !== 'unchecked' &&
                (entry.check.accountKind === 'eoa' || entry.check.accountKind === 'delegated'),
            )
            .flatMap((entry) => byId.get(entry.network) ?? []);
          setMismatch(withCode.length > 0 && withoutCode.length > 0 ? { withCode, withoutCode } : null);
        })
        .catch(() => {
          if (!cancelled) setMismatch(null);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [batchAddress, editingBatch, registry, selectedNetworks]);

  async function saveBatch(rawAddress: string, targetNetworks: readonly Network[]): Promise<void> {
    if (targetNetworks.length === 0) {
      throw new Error('Select at least one network.');
    }
    const canonical = readAddress('eip155', rawAddress);
    const targets = targetNetworks.flatMap((network) => {
      const current = byNetwork.get(network.caip2);
      const replacedAddress =
        current === undefined ? null : addressOf(current.destination.destination);
      if (replacedAddress !== null && isSameAddress('eip155', replacedAddress, canonical)) {
        return [];
      }
      return [{ network: network.caip2, networkName: network.name, replacedAddress }];
    });
    if (targets.length === 0) {
      throw new Error('The selected networks already use this address.');
    }
    const action = setDestinations({
      family: 'eip155',
      livemode,
      address: canonical,
      targets,
    });
    const signature = await signAsOwner(action);
    if (signature === undefined) return;
    await client.post('/v2/destinations', { body: { ...action.params, ...signature } });
    setEditingBatch(false);
    setBatchAddress('');
    setMismatch(null);
    onSaved(
      targets.length === 1 && targets[0] !== undefined
        ? `Your ${targets[0].networkName} address is saved. You can create payments there now.`
        : `Your EVM address is saved for ${listNames(
            targetNetworks.filter((n) => targets.some((t) => t.network === n.caip2)),
          )}.`,
    );
    await reload();
  }

  function toggleNetwork(caip2: string, checked: boolean): void {
    setSelected((current) =>
      checked
        ? current.includes(caip2)
          ? current
          : [...current, caip2]
        : current.filter((id) => id !== caip2),
    );
  }

  function openBatch(): void {
    setSelected(networks.map((n) => n.caip2));
    setEditingBatch((open) => !open);
  }

  const batchSubmitLabel =
    selectedNetworks.length === 1 && selectedNetworks[0] !== undefined
      ? `Set on ${selectedNetworks[0].name} with one signature`
      : selectedNetworks.length > 1
        ? `Set on ${String(selectedNetworks.length)} networks with one signature`
        : 'Select at least one network';

  const batchForm = editingBatch ? (
    <div className="flex flex-col gap-3 rounded-xl border bg-muted p-4">
      <AddressForm
        label={livemode ? 'New EVM address' : 'New EVM testnet address'}
        submitLabel={batchSubmitLabel}
        value={batchAddress}
        onValueChange={setBatchAddress}
        submitDisabled={selectedNetworks.length === 0}
        extraFields={
          <fieldset className="flex flex-col gap-2">
            <legend className="text-sm font-medium">Networks to update</legend>
            <div className="flex flex-col gap-2">
              {networks.map((network) => (
                <CheckboxField
                  key={network.caip2}
                  label={network.name}
                  checked={selected.includes(network.caip2)}
                  onCheckedChange={(checked) => {
                    toggleNetwork(network.caip2, checked);
                  }}
                />
              ))}
            </div>
          </fieldset>
        }
        notice={
          mismatch === null ? null : (
            <Alert variant="warning">
              <AlertTriangleIcon />
              <AlertDescription>
                This address holds a smart contract on {listNames(mismatch.withCode)}, but not on{' '}
                {listNames(mismatch.withoutCode)}. Funds sent on a network without that contract can
                be lost.
              </AlertDescription>
              <AlertActions>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSelected(mismatch.withCode.map((n) => n.caip2));
                    setMismatch(null);
                  }}
                >
                  Select {listNames(mismatch.withCode)} only
                </Button>
              </AlertActions>
            </Alert>
          )
        }
        onSubmit={(addr) => saveBatch(addr, selectedNetworks)}
      />
    </div>
  ) : null;

  return (
    <section aria-label="EVM destinations">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2.5">
            <ChainMark network="Ethereum" className="size-6" />
            <span>{livemode ? 'EVM' : 'EVM testnets'}</span>
          </CardTitle>
          {isOwner && !showUnified && !showEmpty ? (
            <Button
              variant="outline"
              size="sm"
              aria-expanded={editingBatch}
              onClick={openBatch}
            >
              <LayersIcon />
              Set one address for multiple networks
            </Button>
          ) : null}
        </CardHeader>
        <CardContent className="gap-5">
          {showUnified && firstActive !== undefined ? (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap gap-1.5">
                {networks.map((network) => (
                  <Badge key={network.caip2}>
                    {network.name}
                  </Badge>
                ))}
              </div>
              <DestinationAddress
                {...firstActive}
                label={livemode ? 'Your EVM address' : 'Your EVM testnet address'}
              />
              {isOwner ? (
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    aria-expanded={editingBatch}
                    onClick={openBatch}
                  >
                    <PencilIcon />
                    Change EVM address
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setEditingBatch(false);
                      setSeparate(true);
                    }}
                  >
                    Manage each network separately
                  </Button>
                </div>
              ) : null}
              {batchForm}
            </div>
          ) : showEmpty ? (
            <>
              <p className="text-sm text-muted-foreground">
                {livemode ? 'No active EVM addresses.' : 'No active EVM testnet addresses.'}
              </p>
              {isOwner ? (
                <div className="flex flex-col gap-3 border-t pt-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      aria-expanded={editingBatch}
                      onClick={openBatch}
                    >
                      <PlusIcon />
                      Set EVM address
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setEditingBatch(false);
                        setSeparate(true);
                      }}
                    >
                      Manage each network separately
                    </Button>
                  </div>
                  {batchForm}
                </div>
              ) : null}
            </>
          ) : (
            <div className="flex flex-col gap-5">
              {batchForm}
              {networks.map((network, index) => (
                <EvmNetworkRow
                  key={network.caip2}
                  network={network}
                  active={byNetwork.get(network.caip2)}
                  hasDivider={index > 0}
                  onSave={(address, replacedAddress) => saveBatchWithMessage(address, network, replacedAddress)}
                  onRetired={onRetired}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  );

  async function saveBatchWithMessage(
    address: string,
    network: Network,
    replacedAddress: string | null,
  ): Promise<void> {
    const canonical = readAddress('eip155', address);
    const action = setDestinations({
      family: 'eip155',
      livemode,
      address: canonical,
      targets: [{ network: network.caip2, networkName: network.name, replacedAddress }],
    });
    const signature = await signAsOwner(action);
    if (signature === undefined) return;
    await client.post('/v2/destinations', { body: { ...action.params, ...signature } });
    onSaved(
      replacedAddress === null
        ? `Your ${network.name} address is saved. You can create payments on ${network.name} now.`
        : `Your ${network.name} address is changed. The previous one stays in the history.`,
    );
    await reload();
  }
}

interface EvmNetworkRowProps {
  readonly network: Network;
  readonly active: CheckedDestination | undefined;
  readonly hasDivider: boolean;
  readonly onSave: (address: string, replacedAddress: string | null) => Promise<void>;
  readonly onRetired: (retired: RetiredDestination) => void;
}

function EvmNetworkRow({
  network,
  active,
  hasDivider,
  onSave,
  onRetired,
}: EvmNetworkRowProps): ReactElement {
  const { isOwner } = useAccount();
  const [isSetting, setIsSetting] = useState(false);

  return (
    <div
      role="region"
      aria-label={`${network.name} destination`}
      className={hasDivider ? 'flex flex-col gap-3 border-t pt-5' : 'flex flex-col gap-3'}
    >
      <div className="flex items-center gap-2">
        <ChainMark network={network.name} className="size-5" />
        <h3 className="text-sm font-semibold">{network.name}</h3>
      </div>
      {active === undefined ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">No active address.</p>
          {isOwner ? (
            <>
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
                    onSubmit={async (address) => {
                      await onSave(address, null);
                      setIsSetting(false);
                    }}
                  />
                </div>
              ) : null}
            </>
          ) : null}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <DestinationAddress {...active} label={`Your ${network.name} address`} />
          {isOwner ? (
            <SingleOwnerControls
              family="eip155"
              network={network}
              destination={active.destination}
              onChange={(address) => onSave(address, addressOf(active.destination.destination))}
              onRetired={onRetired}
            />
          ) : null}
        </div>
      )}
    </div>
  );
}
