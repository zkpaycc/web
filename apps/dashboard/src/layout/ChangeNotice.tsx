import { Alert, AlertDescription, AlertTitle } from '@zkpay/ui/components/alert';
import { ShieldAlertIcon } from 'lucide-react';
import type { ReactElement } from 'react';
import { useAccount } from '../account/account.ts';
import { addressOf } from '../accounts.ts';
import type { DestinationChange } from '../api/types.ts';
import { Code, Time } from '../components/values.tsx';
import { useConfig } from '../config.ts';
import { networkName } from '../payments/registry.ts';
import { useLocation } from '../router.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
const NOTICE_DAYS = 7;
const ONBOARDING_GRACE_MS = 10 * 60 * 1000;

const VERBS: Readonly<Record<DestinationChange['action'], string>> = {
  add: 'was added',
  change: 'was changed',
  retire: 'was retired',
};

export function ChangeNotice(): ReactElement | null {
  const { registry } = useConfig();
  const { testMode } = useLocation();
  const { changes, merchant } = useAccount();
  const createdAtMs = Date.parse(merchant.created_at);
  const recent = changes.filter(({ action, livemode, applied_at: at }) => {
    const appliedMs = Date.parse(at);
    if (Date.now() - appliedMs > NOTICE_DAYS * DAY_MS) return false;
    if (!livemode && !testMode) return false;
    if (
      action === 'add' &&
      Number.isFinite(createdAtMs) &&
      Number.isFinite(appliedMs) &&
      appliedMs - createdAtMs >= 0 &&
      appliedMs - createdAtMs <= ONBOARDING_GRACE_MS
    ) {
      return false;
    }
    return true;
  });
  if (recent.length === 0) return null;
  return (
    <Alert variant="warning">
      <ShieldAlertIcon />
      <AlertTitle>Destination address updated</AlertTitle>
      <AlertDescription>
        {recent.map(({ id, action, network, livemode, old, new: next, applied_at: at }) => (
          <p key={id}>
            Your {livemode ? 'live' : 'test'} address for {networkName(registry, network)}{' '}
            {VERBS[action]}:{' '}
            <Code long>
              {[old, next].flatMap((one) => (one === null ? [] : [addressOf(one)])).join(' -> ')}
            </Code>
            , signed by the owner wallet on <Time at={at} />.
          </p>
        ))}
        <p>
          Links you already shared still pay the address they were created with. Not you? Your owner
          wallet is no longer safe. Stop sharing links from this account and open a new account with
          a new wallet.
        </p>
      </AlertDescription>
    </Alert>
  );
}
