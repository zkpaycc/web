import { Banner, Button } from '@zkpay/ui';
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
      <div>
        <Button variant="primary" busy={make.busy} onClick={make.run}>
          {kit === undefined ? 'Make my recovery kit' : 'Make it again'}
        </Button>
      </div>
      <ErrorNotice message={make.error} />
      {kit === undefined ? null : <KitFiles kit={kit} />}
    </Page>
  );
}

function KitFiles({ kit: { count, files } }: { readonly kit: RecoveryKit }): ReactElement {
  return (
    <div role="status" className="zk-stack">
      <Banner tone="success" icon="check">
        Your kit is ready, with {count === 1 ? '1 payment' : `${String(count)} payments`}. Download each
        file.
      </Banner>
      <div className="zk-row">
        {files.map(({ name, content }) => (
          <Button
            key={name}
            onClick={() => {
              saveFile(name, content);
            }}
          >
            Download {name}
          </Button>
        ))}
      </div>
    </div>
  );
}
