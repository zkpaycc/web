import { Banner } from '@zkpay/ui';
import type { ReactElement } from 'react';
import { useAccount } from '../account/account.ts';
import { addressOf } from '../accounts.ts';
import type { DestinationChange } from '../api/types.ts';
import { Code, Time } from '../components/values.tsx';
import { familyName } from '../families.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
const NOTICE_DAYS = 7;

const VERBS: Readonly<Record<DestinationChange['action'], string>> = {
  add: 'was added',
  change: 'was changed',
  retire: 'was retired',
};

/** Tells everyone in the account about each new address, so that an unwanted one is noticed. */
export function ChangeNotice(): ReactElement | null {
  const { changes } = useAccount();
  const recent = changes.filter(
    ({ applied_at: at }) => Date.now() - Date.parse(at) <= NOTICE_DAYS * DAY_MS,
  );
  if (recent.length === 0) return null;
  return (
    <Banner tone="warning" icon="alert" surface="trust">
      <div className="zk-stack zk-stack--sm">
        {recent.map(({ id, action, family, old, new: next, applied_at: at }) => (
          <p key={id}>
            Your address for {familyName(family)} {VERBS[action]}:{' '}
            <Code>{[old, next].flatMap((one) => (one === null ? [] : [addressOf(one)])).join(' -> ')}</Code>
            , signed by the owner wallet on <Time at={at} />.
          </p>
        ))}
        <p>
          Links you already shared still pay the address they were created with. Not you? Your owner
          wallet is no longer safe. Stop sharing links from this account and open a new account with
          a new wallet.
        </p>
      </div>
    </Banner>
  );
}
