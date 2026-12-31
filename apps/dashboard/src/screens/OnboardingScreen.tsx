import { Button } from '@zkpay/ui/components/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { CheckboxField } from '@zkpay/ui/components/checkbox-field';
import { FieldGroup } from '@zkpay/ui/components/field';
import { TextField } from '@zkpay/ui/components/text-field';
import { useState, type ReactElement } from 'react';
import { useAccount } from '../account/account.ts';
import { useUnsavedKeys } from '../account/unsaved-keys.tsx';
import { ErrorNotice } from '../components/ErrorNotice.tsx';
import { useConfig } from '../config.ts';
import { DestinationGuideLink, NEW_LINKS_ONLY } from '../destinations/DestinationNotes.tsx';
import { FAMILY_IDS, familyName, type Family } from '../families.ts';
import { useAction } from '../hooks/use-action.ts';
import { setUpAccount } from '../owner-actions/actions.ts';
import { modeNetworks } from '../payments/registry.ts';
import { hrefOf, openHref } from '../router.ts';

const LIST_FORMAT = new Intl.ListFormat('en-GB');

export function OnboardingScreen(): ReactElement {
  const { registry } = useConfig();
  const { client, session, reload, signAsOwner } = useAccount();
  const { keep } = useUnsavedKeys();
  const [typed, setTyped] = useState<Readonly<Partial<Record<Family, string>>>>({
    [session.family]: session.address,
  });
  const [wantsKeys, setWantsKeys] = useState(true);

  const testnets = modeNetworks(registry, true);
  const evmTestnets = testnets.filter((network) => network.family === 'eip155');
  const familyTargets = (family: Family) =>
    family === 'eip155'
      ? evmTestnets
      : testnets.filter((network) => network.family === family);

  const setUp = useAction(async () => {
    const wallets = FAMILY_IDS.flatMap((family) => {
      const address = typed[family] ?? '';
      if (address.trim() === '') return [];
      return familyTargets(family).map((network) => ({
        family,
        network: network.caip2,
        networkName: network.name,
        address,
      }));
    });
    if (wallets.length === 0) throw new Error('Enter at least one address.');
    const action = setUpAccount(wallets, wantsKeys);
    const signature = await signAsOwner(action);
    if (signature === undefined) return;
    const { api_keys: keys } = await client.post('/v2/merchants/me/onboarding', {
      body: { ...action.params, ...signature },
    });
    keep(keys);
    openHref(hrefOf({ to: 'onboarding' }, true), { replace: true });
    await reload();
  });

  return (
    <Card className="rounded-3xl shadow-stage">
      <title>Set your test destinations - zkpay dashboard</title>
      <CardHeader>
        <div className="flex flex-col gap-2 pb-1">
          <div className="grid grid-cols-2 gap-2" aria-hidden="true">
            <span className="h-1.5 rounded-full bg-primary" />
            <span className="h-1.5 rounded-full bg-border" />
          </div>
          <p className="text-xs font-medium text-muted-foreground">Step 1 of 2</p>
        </div>
        <CardTitle render={<h1 className="text-2xl font-semibold tracking-tight" />}>
          Set your test destinations
        </CardTitle>
        <CardDescription>
          Where should test payments go? Using your connected wallet is fine for testnets. You will
          set separate live destinations before taking real money.
        </CardDescription>
      </CardHeader>
      <CardContent className="gap-5">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setUp.run();
          }}
        >
          <FieldGroup>
            {FAMILY_IDS.map((family) => {
              const targets = familyTargets(family);
              if (targets.length === 0) return null;
              const isConnectedFamily = family === session.family;
              const label =
                family === 'eip155'
                  ? 'EVM testnets address'
                  : `${targets[0]?.name ?? familyName(family)} address`;
              const networkHint =
                family === 'eip155'
                  ? `Used for ${LIST_FORMAT.format(targets.map(({ name }) => name))}.`
                  : undefined;
              const hint = [
                networkHint,
                isConnectedFamily
                  ? `Pre-filled from your connected wallet. ${NEW_LINKS_ONLY}`
                  : 'Optional. You can add this later in Settings.',
              ]
                .filter((part): part is string => part !== undefined)
                .join(' ');
              return (
                <TextField
                  key={family}
                  label={label}
                  kind="code"
                  value={typed[family] ?? ''}
                  hint={hint}
                  onValueChange={(address) => {
                    setTyped({ ...typed, [family]: address });
                  }}
                />
              );
            })}
            <DestinationGuideLink />
            <CheckboxField
              label="Also create an API key for test mode and one for live mode"
              hint="You see them once, right after you sign."
              checked={wantsKeys}
              onCheckedChange={setWantsKeys}
            />
            <Button type="submit" className="w-full" busy={setUp.busy}>
              Confirm with one signature
            </Button>
            <ErrorNotice message={setUp.error} />
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}
