import { Banner, Button, CopyButton, PaymentQR, SelectField, TextField } from '@zkpay/ui';
import { useState, type ReactElement } from 'react';
import { useAccount } from '../account/account.ts';
import { shortAddress } from '../accounts.ts';
import type { TeamWallet } from '../api/types.ts';
import { AskFirst } from '../components/AskFirst.tsx';
import { ErrorNotice } from '../components/ErrorNotice.tsx';
import { Loaded } from '../components/Loaded.tsx';
import { Page } from '../components/Page.tsx';
import { Table } from '../components/Table.tsx';
import { Code, Time } from '../components/values.tsx';
import { FAMILY_IDS, familyName, isFamily, type Family } from '../families.ts';
import { useAction } from '../hooks/use-action.ts';
import { useLoad } from '../hooks/use-load.ts';
import { inviteWallet, removeWallet } from '../owner-actions/actions.ts';
import { hrefOf } from '../router.ts';

interface SentInvite {
  readonly id: string;
  readonly address: string;
  readonly expiresAt: string;
}

export default function TeamScreen(): ReactElement {
  const { client, isOwner } = useAccount();
  const [invite, setInvite] = useState<SentInvite>();
  const wallets = useLoad('wallets', (signal) =>
    client.get('/v2/merchants/me/wallets', { signal }),
  );
  return (
    <Page
      title="Team"
      intro="Wallets that work in this account. Staff see every payment, create links and send refunds. Only the owner changes where the money goes."
    >
      <Banner tone="info" icon="info">
        There is no recovery of any kind. If the owner wallet is lost, links you already shared keep
        paying your addresses. To create new links you&apos;d open a new account with a new wallet.
      </Banner>
      {isOwner ? (
        <InviteForm onInvited={setInvite} />
      ) : (
        <p className="zk-field__hint">Only the owner can invite and remove wallets.</p>
      )}
      {invite === undefined ? null : <InviteToShare {...invite} />}
      <Loaded loading={wallets}>
        {({ data }) => (
          <Table
            caption="Wallets in this account"
            columns={['Wallet', 'Network', 'Role', 'Since', 'Remove']}
            empty="No wallets."
          >
            {data.map((wallet) => (
              <WalletRow key={wallet.id} wallet={wallet} onRemoved={wallets.reload} />
            ))}
          </Table>
        )}
      </Loaded>
    </Page>
  );
}

function InviteForm({
  onInvited,
}: {
  readonly onInvited: (invite: SentInvite) => void;
}): ReactElement {
  const { client, signAsOwner } = useAccount();
  const [family, setFamily] = useState<Family>('eip155');
  const [address, setAddress] = useState('');
  const invite = useAction(async () => {
    const action = inviteWallet({ family, address });
    const signature = await signAsOwner(action);
    if (signature === undefined) return;
    const { invite: sent } = await client.post('/v2/merchants/me/wallets', {
      body: { ...action.params, ...signature },
    });
    setAddress('');
    onInvited({ id: sent.id, address: action.params.address, expiresAt: sent.expires_at });
  });
  return (
    <form
      className="zk-inline-form"
      onSubmit={(event) => {
        event.preventDefault();
        invite.run();
      }}
    >
      <SelectField
        label="Kind of wallet"
        value={family}
        options={FAMILY_IDS.map((id) => ({ value: id, label: familyName(id) }))}
        onChange={(next) => {
          if (isFamily(next)) setFamily(next);
        }}
      />
      <TextField
        label="Address of the wallet to invite"
        kind="address"
        value={address}
        onChange={setAddress}
      />
      <Button variant="primary" type="submit" busy={invite.busy} disabled={address.trim() === ''}>
        Invite it with one signature
      </Button>
      <ErrorNotice message={invite.error} />
    </form>
  );
}

function InviteToShare({ id, address, expiresAt }: SentInvite): ReactElement {
  const path = hrefOf({ to: 'acceptInvite', query: { invite: id } }, false);
  const link = `${window.location.origin}${path}`;
  return (
    <div role="status" className="zk-stack zk-stack--sm">
      <p>
        Send this link to the person with <Code>{shortAddress(address)}</Code>. They open it on their own
        device and sign in with that wallet. It works once, until <Time at={expiresAt} />.
      </p>
      <div>
        <CopyButton value={link} label="Copy the invite link" variant="primary" />
      </div>
      <PaymentQR request={link} kind="uri" caption="Opens the invite" networkName="Invite" />
    </div>
  );
}

interface WalletRowProps {
  readonly wallet: TeamWallet;
  readonly onRemoved: () => Promise<void>;
}

function WalletRow({ wallet, onRemoved }: WalletRowProps): ReactElement {
  const { client, isOwner, signAsOwner } = useAccount();
  const { id, family, address, role } = wallet;
  const remove = useAction(async () => {
    if (!isFamily(family)) throw new Error("This page doesn't know this kind of wallet.");
    const signature = await signAsOwner(removeWallet({ id, family, address, role }));
    if (signature === undefined) return;
    await client.delete('/v2/merchants/me/wallets/{id}', {
      path: { id },
      header: {
        'x-zkpay-action-nonce': signature.action_nonce,
        'x-zkpay-action-signature': signature.action_signature,
      },
    });
    await onRemoved();
  });
  return (
    <tr>
      <td>
        <Code>{address}</Code>
      </td>
      <td>{familyName(family)}</td>
      <td>{role === 'owner' ? 'Owner' : 'Staff'}</td>
      <td>
        <Time at={wallet.added_at} />
      </td>
      <td>
        {isOwner && role !== 'owner' ? (
          <AskFirst
            label="Remove"
            question="Remove this wallet from your team?"
            confirmLabel="Remove it"
            busy={remove.busy}
            onConfirm={remove.run}
          >
            <p>
              <Code>{shortAddress(address)}</Code> is signed out at once and sees nothing of this account
              any more.
            </p>
          </AskFirst>
        ) : null}
        <ErrorNotice message={remove.error} />
      </td>
    </tr>
  );
}
