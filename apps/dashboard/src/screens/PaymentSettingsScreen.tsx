import { Button } from '@zkpay/ui/components/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { ChoiceField } from '@zkpay/ui/components/choice-field';
import { FieldGroup } from '@zkpay/ui/components/field';
import { TextField } from '@zkpay/ui/components/text-field';
import { useState, type ReactElement } from 'react';
import { useAccount } from '../account/account.ts';
import type { components } from '@zkpay/sdk/openapi';
import { DoneNotice } from '../components/DoneNotice.tsx';
import { ErrorNotice } from '../components/ErrorNotice.tsx';
import { Facts } from '../components/Facts.tsx';
import { Loaded } from '../components/Loaded.tsx';
import { Page } from '../components/Page.tsx';
import { useAction } from '../hooks/use-action.ts';
import { useLoad } from '../hooks/use-load.ts';
import { basisPointsIn, toleranceToType } from '../payments/tolerance.ts';

type Settings = components['schemas']['MerchantSettingsDto'];
type FastReturnMode = NonNullable<
  components['schemas']['MerchantSettingsRequestDto']['fast_return_mode']
>;

function toFastReturnMode(value: string): FastReturnMode {
  return value === 'stablecoins_up_to' || value === 'always' ? value : 'off';
}

const FAST_RETURN_CHOICES: readonly {
  readonly value: FastReturnMode;
  readonly label: string;
  readonly hint: string;
}[] = [
  {
    value: 'stablecoins_up_to',
    label: 'Stablecoins up to a limit',
    hint: 'For one-time payments in USDC or USDT up to your limit. Customers can go back as soon as the network shows the full amount.',
  },
  {
    value: 'always',
    label: 'Always',
    hint: 'For every one-time payment. Customers can go back as soon as the network shows the full amount.',
  },
  {
    value: 'off',
    label: 'Wait for confirmation',
    hint: 'Customers can go back once the network has confirmed the payment.',
  },
];

const FAST_RETURN_LABELS: Readonly<Record<FastReturnMode, string>> = {
  off: 'Wait for confirmation',
  stablecoins_up_to: 'Stablecoins up to a limit',
  always: 'Always',
};

const AUTO_REDIRECT_PRESETS = [0, 3, 5, 10] as const;
const MOST_REDIRECT_SECONDS = 60;

function centsToDollars(cents: number): string {
  return (cents / 100).toFixed(2);
}

function parseDollarsToCents(typed: string): number {
  const clean = typed.trim().replace(/^\$/, '');
  if (!/^\d+(?:\.\d{1,2})?$/.test(clean)) {
    throw new Error('Enter a valid dollar amount, for example 50.00.');
  }
  const [whole = '0', frac = ''] = clean.split('.');
  const cents = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents) || cents < 0 || cents > 10_000_000) {
    throw new Error('Enter an amount between 0.00 and 100000.00.');
  }
  return cents;
}

function parseRedirectSeconds(typed: string): number {
  const clean = typed.trim();
  const seconds = Number(clean);
  if (!/^\d+$/.test(clean) || seconds > MOST_REDIRECT_SECONDS) {
    throw new Error(`Enter a whole number of seconds from 0 to ${String(MOST_REDIRECT_SECONDS)}.`);
  }
  return seconds;
}

function parseOptionalReturnUrl(typed: string, label: string): string | null {
  const clean = typed.trim();
  if (clean === '') return null;
  if (!URL.canParse(clean)) throw new Error(`Enter a valid URL for ${label}.`);
  const parsed = new URL(clean);
  const isDevLocal =
    import.meta.env.DEV &&
    parsed.protocol === 'http:' &&
    (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
  if (parsed.protocol !== 'https:' && !isDevLocal) {
    throw new Error(`${label} must start with https://.`);
  }
  return clean;
}

export default function PaymentSettingsScreen(): ReactElement {
  const { client, isOwner } = useAccount();
  const settings = useLoad('settings', (signal) => client.get('/v2/merchants/me/settings', { signal }));
  return (
    <Page
      title="Payment settings"
      intro="When customers can go back to your shop, where they go, and when a short payment counts as paid."
    >
      <Loaded loading={settings}>
        {(initial) =>
          isOwner ? (
            <OwnerSettingsForms initial={initial} />
          ) : (
            <StaffSettingsSummary settings={initial} />
          )
        }
      </Loaded>
    </Page>
  );
}

function StaffSettingsSummary({ settings }: { readonly settings: Settings }): ReactElement {
  return (
    <div className="flex max-w-2xl flex-col gap-5">
      <Card>
        <CardHeader>
          <CardTitle>Checkout speed</CardTitle>
          <CardDescription>Only the owner can change checkout settings.</CardDescription>
        </CardHeader>
        <CardContent>
          <Facts
            rows={[
              ['Fast Return', FAST_RETURN_LABELS[toFastReturnMode(settings.fast_return_mode)]],
              ...(settings.fast_return_mode === 'stablecoins_up_to'
                ? [['Fast Return limit', `$${centsToDollars(settings.fast_return_max_usd_cents)}`] as const]
                : []),
              [
                'Automatic return',
                settings.auto_redirect_seconds === 0
                  ? 'Off'
                  : `After ${String(settings.auto_redirect_seconds)} seconds`,
              ],
            ]}
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Default return links</CardTitle>
        </CardHeader>
        <CardContent>
          <Facts
            rows={[
              ['Return URL', settings.default_redirect_url ?? 'Not set'],
              ['Cancel URL', settings.default_cancel_url ?? 'Not set'],
            ]}
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Underpayment allowance</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-pretty">
            A payment that is short by at most {toleranceToType(settings.tolerance_bps)}% still
            counts as paid.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

function OwnerSettingsForms({ initial }: { readonly initial: Settings }): ReactElement {
  const [saved, setSaved] = useState(initial);
  return (
    <div className="flex max-w-2xl flex-col gap-5">
      <CheckoutSpeedCard saved={saved} onSaved={setSaved} />
      <ReturnLinksCard saved={saved} onSaved={setSaved} />
      <ToleranceCard saved={saved} onSaved={setSaved} />
    </div>
  );
}

interface CardProps {
  readonly saved: Settings;
  readonly onSaved: (next: Settings) => void;
}

function CheckoutSpeedCard({ saved, onSaved }: CardProps): ReactElement {
  const { client } = useAccount();
  const [mode, setMode] = useState<FastReturnMode>(() => toFastReturnMode(saved.fast_return_mode));
  const [maxUsd, setMaxUsd] = useState(() => centsToDollars(saved.fast_return_max_usd_cents));
  const [autoSeconds, setAutoSeconds] = useState(() => String(saved.auto_redirect_seconds));
  const [isSaved, setIsSaved] = useState(false);

  const save = useAction(async () => {
    const next = await client.patch('/v2/merchants/me/settings', {
      body: {
        fast_return_mode: mode,
        fast_return_max_usd_cents: parseDollarsToCents(maxUsd),
        auto_redirect_seconds: parseRedirectSeconds(autoSeconds),
      },
    });
    setMode(toFastReturnMode(next.fast_return_mode));
    setMaxUsd(centsToDollars(next.fast_return_max_usd_cents));
    setAutoSeconds(String(next.auto_redirect_seconds));
    onSaved(next);
    setIsSaved(true);
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Checkout speed</CardTitle>
        <CardDescription>
          How soon customers can go back to your shop. Whatever you choose, ship the order when your
          server gets <code>payment.confirmed</code>.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setIsSaved(false);
            save.run();
          }}
        >
          <FieldGroup>
            <ChoiceField
              label="Fast Return"
              value={mode}
              onValueChange={(next) => {
                setMode(next);
                setIsSaved(false);
              }}
              choices={FAST_RETURN_CHOICES}
            />
            {mode === 'stablecoins_up_to' ? (
              <TextField
                label="Fast Return limit (USD)"
                kind="amount"
                suffix="USD"
                value={maxUsd}
                onValueChange={(next) => {
                  setMaxUsd(next);
                  setIsSaved(false);
                }}
                hint="A larger payment waits for its confirmation."
              />
            ) : null}
            <div className="flex flex-col gap-2">
              <TextField
                label="Automatic return after"
                kind="amount"
                suffix="sec"
                value={autoSeconds}
                onValueChange={(next) => {
                  setAutoSeconds(next);
                  setIsSaved(false);
                }}
                hint={`From 0 to ${String(MOST_REDIRECT_SECONDS)} seconds. With 0, customers go back when they click the button.`}
              />
              <div role="group" aria-label="Common times" className="flex flex-wrap gap-2">
                {AUTO_REDIRECT_PRESETS.map((preset) => (
                  <Button
                    key={preset}
                    type="button"
                    size="sm"
                    variant={autoSeconds === String(preset) ? 'secondary' : 'outline'}
                    aria-pressed={autoSeconds === String(preset)}
                    className="min-h-11 min-w-11"
                    onClick={() => {
                      setAutoSeconds(String(preset));
                      setIsSaved(false);
                    }}
                  >
                    {preset === 0 ? 'Off' : `${String(preset)}s`}
                  </Button>
                ))}
              </div>
            </div>
            <div>
              <Button type="submit" busy={save.busy}>
                Save checkout speed
              </Button>
            </div>
            <DoneNotice>
              {isSaved ? 'Saved. Applies to payments created from now on.' : undefined}
            </DoneNotice>
            <ErrorNotice message={save.error} />
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}

function ReturnLinksCard({ saved, onSaved }: CardProps): ReactElement {
  const { client } = useAccount();
  const [redirectUrl, setRedirectUrl] = useState(saved.default_redirect_url ?? '');
  const [cancelUrl, setCancelUrl] = useState(saved.default_cancel_url ?? '');
  const [isSaved, setIsSaved] = useState(false);

  const save = useAction(async () => {
    const next = await client.patch('/v2/merchants/me/settings', {
      body: {
        default_redirect_url: parseOptionalReturnUrl(redirectUrl, 'Default return URL'),
        default_cancel_url: parseOptionalReturnUrl(cancelUrl, 'Default cancel URL'),
      },
    });
    setRedirectUrl(next.default_redirect_url ?? '');
    setCancelUrl(next.default_cancel_url ?? '');
    onSaved(next);
    setIsSaved(true);
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Default return links</CardTitle>
        <CardDescription>
          For new payments that don't name links of their own.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setIsSaved(false);
            save.run();
          }}
        >
          <FieldGroup>
            <TextField
              label="Default return URL"
              kind="url"
              value={redirectUrl}
              placeholder="https://shop.example/thanks"
              onValueChange={(next) => {
                setRedirectUrl(next);
                setIsSaved(false);
              }}
              hint="Where customers go after they have paid."
            />
            <TextField
              label="Default cancel URL"
              kind="url"
              value={cancelUrl}
              placeholder="https://shop.example/cart"
              onValueChange={(next) => {
                setCancelUrl(next);
                setIsSaved(false);
              }}
              hint="Where the back link goes as long as nothing is paid."
            />
            <div>
              <Button type="submit" variant="outline" busy={save.busy}>
                Save return links
              </Button>
            </div>
            <DoneNotice>
              {isSaved ? 'Saved. Applies to payments created from now on.' : undefined}
            </DoneNotice>
            <ErrorNotice message={save.error} />
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}

function ToleranceCard({ saved, onSaved }: CardProps): ReactElement {
  const { client } = useAccount();
  const [typed, setTyped] = useState(() => toleranceToType(saved.tolerance_bps));
  const [isSaved, setIsSaved] = useState(false);

  const save = useAction(async () => {
    const next = await client.patch('/v2/merchants/me/settings', {
      body: { tolerance_bps: basisPointsIn(typed) },
    });
    setTyped(toleranceToType(next.tolerance_bps));
    onSaved(next);
    setIsSaved(true);
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Underpayment allowance</CardTitle>
        <CardDescription>
          Some exchanges take their fee out of what they send, so a little less arrives.
        </CardDescription>
      </CardHeader>
      <CardContent>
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
              hint="From 0 to 10. For customers who pay from an exchange, 1 is a good start."
            />
            <div>
              <Button type="submit" variant="outline" busy={save.busy}>
                Save allowance
              </Button>
            </div>
            <DoneNotice>
              {isSaved ? 'Saved. Applies to payments created from now on.' : undefined}
            </DoneNotice>
            <ErrorNotice message={save.error} />
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}
