import { Alert, AlertDescription } from '@zkpay/ui/components/alert';
import { Badge } from '@zkpay/ui/components/badge';
import { Button } from '@zkpay/ui/components/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { CheckboxField } from '@zkpay/ui/components/checkbox-field';
import { FieldGroup } from '@zkpay/ui/components/field';
import { TextField } from '@zkpay/ui/components/text-field';
import { ShieldAlertIcon } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useAccount } from '../account/account.ts';
import { useUnsavedKeys } from '../account/unsaved-keys.tsx';
import { ErrorNotice } from '../components/ErrorNotice.tsx';
import { useConfig } from '../config.ts';
import { DestinationGuideLink, NEW_LINKS_ONLY } from '../destinations/DestinationNotes.tsx';
import { FAMILY_IDS, familyName, type Family } from '../families.ts';
import { useAction } from '../hooks/use-action.ts';
import { setUpAccount } from '../owner-actions/actions.ts';
import { mainnetNames } from '../payments/registry.ts';
import { useNavigate } from '../router.ts';

export function OnboardingScreen(): ReactElement {
  const { registry } = useConfig();
  const { client, session, reload, signAsOwner } = useAccount();
  const { keep } = useUnsavedKeys();
  const navigate = useNavigate();
  const [typed, setTyped] = useState<Readonly<Partial<Record<Family, string>>>>({
    [session.family]: session.address,
  });
  const [wantsKeys, setWantsKeys] = useState(true);

  const setUp = useAction(async () => {
    const wallets = FAMILY_IDS.map((family) => ({ family, address: typed[family] ?? '' })).filter(
      ({ address }) => address.trim() !== '',
    );
    if (wallets.length === 0) throw new Error('Enter at least one address.');
    const action = setUpAccount(wallets, wantsKeys);
    const signature = await signAsOwner(action);
    if (signature === undefined) return;
    const { api_keys: keys } = await client.post('/v2/merchants/me/onboarding', {
      body: { ...action.params, ...signature },
    });
    keep(keys);
    navigate({ to: 'onboarding' }, { replace: true });
    await reload();
  });

  return (
    <Card className="shadow-sm">
      <title>Set your destinations - zkpay dashboard</title>
      <CardHeader>
        <div className="pb-1">
          <Badge variant="info">Step 1 of 2</Badge>
        </div>
        <CardTitle render={<h1 className="text-2xl font-semibold tracking-tight" />}>
          Set your destinations
        </CardTitle>
        <CardDescription>
          Where should your money go? One address is enough. An EVM address receives on {mainnetNames(registry, 'eip155')}.
        </CardDescription>
      </CardHeader>
      <CardContent className="gap-5">
        <Alert variant="warning">
          <ShieldAlertIcon />
          <AlertDescription>
            You sign in with this wallet. For real money, enter the address of another one, such as
            a hardware wallet or a multisig that never connects to the dashboard.
          </AlertDescription>
        </Alert>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setUp.run();
          }}
        >
          <FieldGroup>
            {FAMILY_IDS.map((family) => {
              const isConnectedFamily = family === session.family;
              return (
                <TextField
                  key={family}
                  label={`${familyName(family)} address`}
                  kind="code"
                  value={typed[family] ?? ''}
                  hint={
                    isConnectedFamily
                      ? `This is the address of your connected wallet. ${NEW_LINKS_ONLY}`
                      : 'Optional. You can add this later in Settings.'
                  }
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
