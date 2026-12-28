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
        <div className="flex items-center gap-2 pb-1">
          <Badge variant="info">Step 1 of 2</Badge>
          <span className="text-xs text-muted-foreground">Destinations</span>
        </div>
        <CardTitle render={<h1 className="text-2xl font-semibold tracking-tight" />}>
          Step 1 of 2: Set your destinations
        </CardTitle>
        <CardDescription>
          Enter at least one wallet address where your customer payments will be forwarded. An EVM
          address receives on {mainnetNames(registry, 'eip155')}.
        </CardDescription>
      </CardHeader>
      <CardContent className="gap-5">
        <Alert variant="warning">
          <ShieldAlertIcon />
          <AlertDescription>
            Your connected wallet is for dashboard operations only. For production revenue, we
            recommend replacing the prefilled address with a separate wallet (such as a cold wallet
            or multisig) that never connects to the dashboard.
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
                      ? `Prefilled from your connected wallet. ${NEW_LINKS_ONLY}`
                      : 'Optional. You can add this later in Settings.'
                  }
                  onValueChange={(address) => {
                    setTyped({ ...typed, [family]: address });
                  }}
                />
              );
            })}
            <p className="text-xs text-pretty text-muted-foreground">
              One is enough. You can add the others later. {NEW_LINKS_ONLY}
            </p>
            <DestinationGuideLink />
            <CheckboxField
              label="Also generate starter API keys (Test + Live)"
              hint="Shown once right after you sign so you can drop them into your server."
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
