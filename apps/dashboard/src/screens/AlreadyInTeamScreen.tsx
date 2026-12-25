import type { ReactElement } from 'react';
import { useAccount } from '../account/account.ts';
import { shortAddress } from '../accounts.ts';
import { Page } from '../components/Page.tsx';
import { Code } from '../components/values.tsx';

/** Someone opened an invite with a wallet that already has an account. */
export function AlreadyInTeamScreen(): ReactElement {
  const { merchant, session } = useAccount();
  return (
    <Page title="This wallet can't accept the invite">
      <p>
        <Code>{shortAddress(session.address)}</Code> already belongs to{' '}
        {merchant.display_name ?? 'a merchant account'}, and a wallet can be in one account only. Sign
        out, then sign in with the wallet that was invited.
      </p>
    </Page>
  );
}
