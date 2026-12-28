import { Button } from '@zkpay/ui/components/button';
import { SendIcon } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useAccount } from '../account/account.ts';
import type { WebhookEndpoint } from '../api/types.ts';
import { DoneNotice } from '../components/DoneNotice.tsx';
import { ErrorNotice } from '../components/ErrorNotice.tsx';
import { useAction } from '../hooks/use-action.ts';

export function PingButton({
  endpoint,
}: {
  readonly endpoint: Pick<WebhookEndpoint, 'id'>;
}): ReactElement {
  const { client } = useAccount();
  const [isSent, setIsSent] = useState(false);
  const ping = useAction(async () => {
    setIsSent(false);
    await client.post('/v2/webhook-endpoints/{id}/ping', { path: { id: endpoint.id } });
    setIsSent(true);
  });
  return (
    <div className="flex flex-col items-start gap-2">
      <Button variant="outline" size="sm" busy={ping.busy} onClick={ping.run}>
        <SendIcon />
        Send test ping
      </Button>
      <DoneNotice>
        {isSent ? 'The ping is on its way. Reload the page to see the answer.' : undefined}
      </DoneNotice>
      <ErrorNotice message={ping.error} />
    </div>
  );
}
