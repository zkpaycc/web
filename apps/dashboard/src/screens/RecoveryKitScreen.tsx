import { Alert, AlertDescription } from '@zkpay/ui/components/alert';
import { Button } from '@zkpay/ui/components/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { CircleCheckIcon, DownloadIcon, ShieldCheckIcon } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useAccount } from '../account/account.ts';
import { ErrorNotice } from '../components/ErrorNotice.tsx';
import { Page } from '../components/Page.tsx';
import { useConfig } from '../config.ts';
import { saveFile } from '../download.ts';
import { useAction } from '../hooks/use-action.ts';
import { buildRecoveryKit, type RecoveryKit } from '../recovery-kit/build-kit.ts';
import { loadKitRows } from '../recovery-kit/load-payments.ts';
import { useLocation } from '../router.ts';

export default function RecoveryKitScreen(): ReactElement {
  const { client, merchant } = useAccount();
  const { payHost } = useConfig();
  const { testMode } = useLocation();
  const [kit, setKit] = useState<RecoveryKit>();
  const make = useAction(async () => {
    const rows = await loadKitRows({
      client,
      since: merchant.created_at,
      livemode: !testMode,
    });
    setKit(
      await buildRecoveryKit(rows, {
        merchant: merchant.display_name ?? 'Merchant',
        payHost,
        madeAt: new Date(),
      }),
    );
  });
  return (
    <Page
      title="Recovery kit"
      intro={`Every ${testMode ? 'test' : 'live'} payment you ever created, with the steps that get your money without zkpay. It holds no secrets. Keep a copy somewhere else.`}
    >
      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheckIcon className="size-5 text-primary" />
            <span>Build your offline kit</span>
          </CardTitle>
          <CardDescription>
            Generates JSONL payment records, a checksummed manifest, and step-by-step instructions
            for forwarding funds directly on chain.
          </CardDescription>
        </CardHeader>
        <CardContent className="gap-4">
          <div>
            <Button busy={make.busy} onClick={make.run}>
              {kit === undefined ? 'Make my recovery kit' : 'Make it again'}
            </Button>
          </div>
          <ErrorNotice message={make.error} />
          {kit === undefined ? null : <KitFiles kit={kit} />}
        </CardContent>
      </Card>
    </Page>
  );
}

function KitFiles({ kit: { count, files } }: { readonly kit: RecoveryKit }): ReactElement {
  return (
    <div role="status" className="flex flex-col gap-4 border-t pt-4">
      <Alert variant="success">
        <CircleCheckIcon />
        <AlertDescription>
          Your kit is ready, with {count === 1 ? '1 payment' : `${String(count)} payments`}.
          Download each file.
        </AlertDescription>
      </Alert>
      <div className="flex flex-wrap gap-2">
        {files.map(({ name, content }) => (
          <Button
            key={name}
            variant="outline"
            size="sm"
            onClick={() => {
              saveFile(name, content);
            }}
          >
            <DownloadIcon />
            Download {name}
          </Button>
        ))}
      </div>
    </div>
  );
}
