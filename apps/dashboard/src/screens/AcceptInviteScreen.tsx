import { Button } from '@zkpay/ui/components/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import type { ReactElement } from 'react';
import type { ApiClient } from '../api/client.ts';
import type { ReceivedInvite } from '../api/types.ts';
import { ErrorNotice } from '../components/ErrorNotice.tsx';
import { Loaded } from '../components/Loaded.tsx';
import { Time } from '../components/values.tsx';
import { useAction } from '../hooks/use-action.ts';
import { useLoad } from '../hooks/use-load.ts';
import { useNavigate } from '../router.ts';
import { inviteText } from '../session/invite-text.ts';
import type { Session } from '../session/session.ts';
import { signWithSessionWallet } from '../session/sign-with-session.ts';

export interface AcceptInviteScreenProps {
  readonly inviteId: string;
  readonly client: ApiClient;
  readonly session: Session;
  readonly onJoined: () => Promise<void>;
}

interface InviteToSign {
  readonly invite: ReceivedInvite;
  readonly text: string;
}

export function AcceptInviteScreen({
  inviteId,
  client,
  session,
  onJoined,
}: AcceptInviteScreenProps): ReactElement {
  const loading = useLoad<InviteToSign>(inviteId, async (signal) => {
    const invite = await client.get('/v2/wallet-invites/{id}', { path: { id: inviteId }, signal });
    return { invite, text: inviteText(invite, session) };
  });
  return (
    <Card className="shadow-sm">
      <title>Join a team - zkpay dashboard</title>
      <CardHeader>
        <CardTitle render={<h1 className="text-2xl font-semibold tracking-tight" />}>
          Join a team
        </CardTitle>
        <CardDescription>Review the team invitation before signing with your wallet.</CardDescription>
      </CardHeader>
      <CardContent className="gap-4">
        <Loaded loading={loading}>
          {(received) => (
            <ReceivedInviteForm
              {...received}
              client={client}
              session={session}
              onJoined={onJoined}
            />
          )}
        </Loaded>
      </CardContent>
    </Card>
  );
}

type ReceivedInviteFormProps = InviteToSign & Omit<AcceptInviteScreenProps, 'inviteId'>;

function ReceivedInviteForm({
  invite,
  text,
  client,
  session,
  onJoined,
}: ReceivedInviteFormProps): ReactElement {
  const navigate = useNavigate();
  const join = useAction(async () => {
    const signature = await signWithSessionWallet(session, text);
    await client.post('/v2/wallet-invites/{id}/accept', {
      path: { id: invite.id },
      body: { signature },
    });
    navigate({ to: 'home' }, { replace: true });
    await onJoined();
  });
  return (
    <>
      <p className="text-sm text-pretty">
        {invite.merchant.display_name ?? 'A merchant'} invites this wallet to work in its account.
        You will see every payment, create links and send refunds. Only the owner changes where the
        money goes. The invite ends on <Time at={invite.expires_at} />.
      </p>
      <div className="flex flex-col gap-1.5">
        <h2 className="text-sm font-medium">What you sign</h2>
        <pre
          dir="ltr"
          translate="no"
          className="overflow-x-auto rounded-xl border bg-muted p-4 font-mono text-xs/relaxed whitespace-pre-wrap text-foreground"
        >
          {text}
        </pre>
      </div>
      <Button className="w-full" busy={join.busy} onClick={join.run}>
        Sign and join
      </Button>
      <ErrorNotice message={join.error} />
    </>
  );
}
