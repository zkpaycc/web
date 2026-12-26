import { Banner, Button, Checkbox, TextField } from '@zkpay/ui';
import { useState, type ReactElement } from 'react';
import { useAccount } from '../account/account.ts';
import { useUnsavedKeys } from '../account/unsaved-keys.tsx';
import { ErrorNotice } from '../components/ErrorNotice.tsx';
import { useConfig } from '../config.ts';
import { FAMILY_IDS, familyName, type Family } from '../families.ts';
import { useAction } from '../hooks/use-action.ts';
import { setUpAccount } from '../owner-actions/actions.ts';
import { mainnetNames } from '../payments/registry.ts';
import { useNavigate } from '../router.ts';
import { DestinationGuideLink, NEW_LINKS_ONLY } from '../destinations/DestinationNotes.tsx';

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
    <section className="zk-card zk-stack">
      <title>Set your destinations - zkpay dashboard</title>
      <h1>Step 1 of 2: Set your destinations</h1>
      <Banner tone="warning" icon="alert" surface="trust">
        Your connected wallet is for dashboard operations only. For production revenue, we recommend
        replacing the prefilled address with a separate wallet (such as a cold wallet or multisig) that
        never connects to the dashboard.
      </Banner>
      {FAMILY_IDS.map((family) => (
        <TextField
          key={family}
          label={`${familyName(family)} address`}
          kind="address"
          value={typed[family] ?? ''}
          hint={NEW_LINKS_ONLY}
          onChange={(address) => {
            setTyped({ ...typed, [family]: address });
          }}
        />
      ))}
      <p className="zk-field__hint">
        One is enough. You can add the others later. An EVM address receives on{' '}
        {mainnetNames(registry, 'eip155')}.
      </p>
      <DestinationGuideLink />
      <Checkbox checked={wantsKeys} onChange={setWantsKeys}>
        Also generate starter API keys (Test + Live)
      </Checkbox>
      <Button variant="primary" fullWidth busy={setUp.busy} onClick={setUp.run}>
        Confirm with one signature
      </Button>
      <ErrorNotice message={setUp.error} />
    </section>
  );
}
