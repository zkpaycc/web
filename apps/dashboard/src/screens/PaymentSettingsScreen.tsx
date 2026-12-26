import { Button, TextField } from '@zkpay/ui';
import { useState, type ReactElement } from 'react';
import { useAccount } from '../account/account.ts';
import { DoneNotice } from '../components/DoneNotice.tsx';
import { ErrorNotice } from '../components/ErrorNotice.tsx';
import { Loaded } from '../components/Loaded.tsx';
import { Page } from '../components/Page.tsx';
import { useAction } from '../hooks/use-action.ts';
import { useLoad } from '../hooks/use-load.ts';
import { basisPointsIn, toleranceToType } from '../payments/tolerance.ts';

export default function PaymentSettingsScreen(): ReactElement {
  const { client, isOwner } = useAccount();
  const settings = useLoad('settings', (signal) => client.get('/v2/merchant/settings', { signal }));
  return (
    <Page title="Payment settings">
      <Loaded loading={settings}>
        {({ tolerance_bps: saved }) =>
          isOwner ? (
            <ToleranceForm saved={saved} />
          ) : (
            <p>
              A payment that is short by at most {toleranceToType(saved)}% still counts as paid. Only the
              owner can change this.
            </p>
          )
        }
      </Loaded>
    </Page>
  );
}

function ToleranceForm({ saved }: { readonly saved: number }): ReactElement {
  const { client } = useAccount();
  const [typed, setTyped] = useState(() => toleranceToType(saved));
  const [isSaved, setIsSaved] = useState(false);
  const save = useAction(async () => {
    const { tolerance_bps: now } = await client.patch('/v2/merchant/settings', {
      body: { tolerance_bps: basisPointsIn(typed) },
    });
    setTyped(toleranceToType(now));
    setIsSaved(true);
  });
  return (
    <form
      className="zk-stack"
      onSubmit={(event) => {
        event.preventDefault();
        setIsSaved(false);
        save.run();
      }}
    >
      <TextField
        label="Accept payments that are short by up to (%)"
        kind="amount"
        value={typed}
        onChange={(next) => {
          setTyped(next);
          setIsSaved(false);
        }}
        hint="From 0 to 10. 1 is a good start when your customers pay from an exchange, which can take its fee out of what it sends."
      />
      <div>
        <Button variant="primary" type="submit" busy={save.busy}>
          Save
        </Button>
      </div>
      <DoneNotice>{isSaved ? 'Saved. It counts for payments you create from now on.' : undefined}</DoneNotice>
      <ErrorNotice message={save.error} />
    </form>
  );
}
