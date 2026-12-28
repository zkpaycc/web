import { Button } from '@zkpay/ui/components/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { FieldGroup } from '@zkpay/ui/components/field';
import { TextField } from '@zkpay/ui/components/text-field';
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
    <Page
      title="Payment settings"
      intro="Configure how short payments are handled across your new payment links."
    >
      <Loaded loading={settings}>
        {({ tolerance_bps: saved }) => (
          <Card className="max-w-xl">
            <CardHeader>
              <CardTitle>Underpayment allowance</CardTitle>
              <CardDescription>
                Helpful when customers withdraw from exchanges that deduct a small withdrawal fee.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {isOwner ? (
                <ToleranceForm saved={saved} />
              ) : (
                <p className="text-sm text-pretty">
                  A payment that is short by at most {toleranceToType(saved)}% still counts as paid.
                  Only the owner can change this.
                </p>
              )}
            </CardContent>
          </Card>
        )}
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
      onSubmit={(event) => {
        event.preventDefault();
        setIsSaved(false);
        save.run();
      }}
    >
      <FieldGroup>
        <TextField
          label="Accept payments that are short by up to (%)"
          kind="amount"
          suffix="%"
          value={typed}
          onValueChange={(next) => {
            setTyped(next);
            setIsSaved(false);
          }}
          hint="From 0 to 10. 1 is a good start when your customers pay from an exchange, which can take its fee out of what it sends."
        />
        <div>
          <Button type="submit" busy={save.busy}>
            Save
          </Button>
        </div>
        <DoneNotice>
          {isSaved ? 'Saved. It counts for payments you create from now on.' : undefined}
        </DoneNotice>
        <ErrorNotice message={save.error} />
      </FieldGroup>
    </form>
  );
}
