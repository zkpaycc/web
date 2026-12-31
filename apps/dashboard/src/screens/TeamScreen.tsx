import { Alert, AlertDescription } from '@zkpay/ui/components/alert';
import { Badge } from '@zkpay/ui/components/badge';
import { Button } from '@zkpay/ui/components/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { CopyButton } from '@zkpay/ui/components/copy-button';
import { CopyValue } from '@zkpay/ui/components/copy-value';
import { SelectField } from '@zkpay/ui/components/select-field';
import { TableCell, TableRow } from '@zkpay/ui/components/table';
import { TextField } from '@zkpay/ui/components/text-field';
import { QrCode } from '@zkpay/ui/payment/qr-code';
import { InfoIcon, UsersIcon } from 'lucide-react';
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
      intro="Wallets that work in this account. Staff see every payment and create new payments. Only the owner changes where the money goes."
    >
      <Alert variant="info">
        <InfoIcon />
        <AlertDescription>
          Nobody can restore a lost owner wallet, not even zkpay. Links you already shared keep
          paying your addresses. For new links you&apos;d open a new account with a new wallet.
        </AlertDescription>
      </Alert>

      {isOwner ? (
        <Card>
          <CardHeader>
            <CardTitle>Invite a team wallet</CardTitle>
            <CardDescription>
              The invited person opens the invite link on their own device and signs in with that
              wallet.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <InviteForm onInvited={setInvite} />
          </CardContent>
        </Card>
      ) : (
        <Alert variant="info">
          <InfoIcon />
          <AlertDescription>Only the owner can invite and remove wallets.</AlertDescription>
        </Alert>
      )}

      {invite === undefined ? null : <InviteToShare {...invite} />}

      <Loaded loading={wallets}>
        {({ data }) => (
          <Table
            caption="Wallets in this account"
            columns={isOwner ? ['Wallet', 'Network', 'Role', 'Since', 'Remove'] : ['Wallet', 'Network', 'Role', 'Since']}
            empty="No wallets."
            emptyIcon={<UsersIcon />}
            mobileCards={data.map((wallet) => (
              <WalletCard key={wallet.id} wallet={wallet} onRemoved={wallets.reload} />
            ))}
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
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        invite.run();
      }}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[12rem_minmax(0,1fr)]">
        <SelectField
          label="Kind of wallet"
          value={family}
          options={FAMILY_IDS.map((id) => ({ value: id, label: familyName(id) }))}
          onValueChange={(next) => {
            if (isFamily(next)) setFamily(next);
          }}
        />
        <TextField
          label="Address of the wallet to invite"
          kind="code"
          value={address}
          onValueChange={setAddress}
        />
      </div>
      <div>
        <Button type="submit" busy={invite.busy} disabled={address.trim() === ''}>
          Invite it with one signature
        </Button>
      </div>
      <ErrorNotice message={invite.error} />
    </form>
  );
}

function InviteToShare({ id, address, expiresAt }: SentInvite): ReactElement {
  const path = hrefOf({ to: 'acceptInvite', query: { invite: id } }, false);
  const link = `${window.location.origin}${path}`;
  return (
    <Card role="status" className="border-success/40 bg-success-subtle/30">
      <CardHeader>
        <CardTitle>Invite ready to share</CardTitle>
        <CardDescription>
          Send this link to the person with <Code>{shortAddress(address)}</Code>. They open it on
          their own device and sign in with that wallet. It works once, until{' '}
          <Time at={expiresAt} />.
        </CardDescription>
      </CardHeader>
      <CardContent className="gap-4">
        <div className="flex flex-col gap-3 rounded-xl border bg-card p-4">
          <CopyValue long className="text-xs text-muted-foreground">
            {link}
          </CopyValue>
          <div>
            <CopyButton value={link} label="Copy the invite link" variant="outline" size="sm" />
          </div>
        </div>
        <div className="flex flex-col items-center gap-3">
          <QrCode payload={link} ecc="M" caption="Opens the invite" />
        </div>
      </CardContent>
    </Card>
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
    <TableRow>
      <TableCell>
        <Code long>{address}</Code>
      </TableCell>
      <TableCell>{familyName(family)}</TableCell>
      <TableCell>
        <Badge variant={role === 'owner' ? 'info' : 'default'}>
          {role === 'owner' ? 'Owner' : 'Staff'}
        </Badge>
      </TableCell>
      <TableCell className="text-muted-foreground">
        <Time at={wallet.added_at} />
      </TableCell>
      {isOwner ? (
        <TableCell>
          {role !== 'owner' ? (
            <AskFirst
              label="Remove"
              question="Remove this wallet from your team?"
              confirmLabel="Remove it"
              busy={remove.busy}
              onConfirm={remove.run}
            >
              <p>
                <Code>{shortAddress(address)}</Code> is signed out at once and sees nothing of this
                account any more.
              </p>
            </AskFirst>
          ) : null}
          <ErrorNotice message={remove.error} />
        </TableCell>
      ) : null}
    </TableRow>
  );
}

function WalletCard({ wallet, onRemoved }: WalletRowProps): ReactElement {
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
    <Card size="sm" role="listitem">
      <CardContent className="gap-2.5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium">{familyName(family)}</span>
          <Badge variant={role === 'owner' ? 'info' : 'default'}>
            {role === 'owner' ? 'Owner' : 'Staff'}
          </Badge>
        </div>
        <Code long>{address}</Code>
        <span className="text-muted-foreground">
          Added <Time at={wallet.added_at} />
        </span>
        {isOwner && role !== 'owner' ? (
          <div className="flex flex-col items-start gap-2 border-t pt-2">
            <AskFirst
              label="Remove"
              question="Remove this wallet from your team?"
              confirmLabel="Remove it"
              busy={remove.busy}
              onConfirm={remove.run}
            >
              <p>
                <Code>{shortAddress(address)}</Code> is signed out at once and sees nothing of this
                account any more.
              </p>
            </AskFirst>
            <ErrorNotice message={remove.error} />
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
