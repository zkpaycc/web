import { Alert, AlertActions, AlertDescription, AlertTitle } from '@zkpay/ui/components/alert';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@zkpay/ui/components/alert-dialog';
import { AppFooter } from '@zkpay/ui/components/app-footer';
import { Badge } from '@zkpay/ui/components/badge';
import { Button } from '@zkpay/ui/components/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@zkpay/ui/components/card';
import { CheckboxField } from '@zkpay/ui/components/checkbox-field';
import { ChoiceField } from '@zkpay/ui/components/choice-field';
import { CopyButton } from '@zkpay/ui/components/copy-button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@zkpay/ui/components/dialog';
import { Disclosure } from '@zkpay/ui/components/disclosure';
import { DisplaySettings } from '@zkpay/ui/components/display-settings';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@zkpay/ui/components/empty';
import { Fact, FactList } from '@zkpay/ui/components/fact-list';
import { FieldGroup } from '@zkpay/ui/components/field';
import { ExternalLink, Link } from '@zkpay/ui/components/link';
import { PasteButton } from '@zkpay/ui/components/paste-button';
import { SelectField } from '@zkpay/ui/components/select-field';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@zkpay/ui/components/sheet';
import { Skeleton } from '@zkpay/ui/components/skeleton';
import { SkipLink } from '@zkpay/ui/components/skip-link';
import { StopScreen } from '@zkpay/ui/components/stop-screen';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@zkpay/ui/components/table';
import { TextField } from '@zkpay/ui/components/text-field';
import { UiProvider } from '@zkpay/ui/components/ui-provider';
import { AssetMark } from '@zkpay/ui/brand/asset-mark';
import { ChainMark } from '@zkpay/ui/brand/chain-mark';
import { ZkpayLogo } from '@zkpay/ui/brand/logo';
import { AddressBlock, AddressPlaceholder } from '@zkpay/ui/payment/address-block';
import { IdText } from '@zkpay/ui/payment/id-text';
import { NetworkBadge } from '@zkpay/ui/payment/network-badge';
import { PaymentQr } from '@zkpay/ui/payment/payment-qr';
import { CopyIcon, InboxIcon, MenuIcon, PlusIcon, SettingsIcon } from 'lucide-react';
import { useState, type ReactElement, type ReactNode } from 'react';
import { uiAr } from '../../i18n/src/ui.ar.ts';
import { uiEn } from '../../i18n/src/ui.en.ts';

const BUTTONS = ['default', 'outline', 'secondary', 'ghost', 'destructive', 'link'] as const;
const NETWORKS = ['Ethereum', 'Base', 'BNB Smart Chain', 'Solana', 'Sui', 'Another network'];
const COINS = ['USDC', 'USDT', 'ETH', 'BNB', 'SOL', 'SUI', undefined];
const EVM_ADDRESS = '0x9F3a6c1e5B7D2048aAc41b2E6f0D9b83C75e1A24';
const SOLANA_ADDRESS = '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU';
const PAYMENT_ID = `zkpay1${'qx7f3k9m2p5t8w4z6c1v'.repeat(13)}9k2dxx7m`;
const TONES = ['default', 'info', 'success', 'warning', 'destructive'] as const;

function Section({ title, children }: { readonly title: string; readonly children: ReactNode }): ReactElement {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-xs font-semibold text-muted-foreground uppercase">{title}</h2>
      {children}
    </section>
  );
}

function Everything({ event, setEvent }: EverythingProps): ReactElement {
  const [isTest, setIsTest] = useState(true);
  const [busy, setBusy] = useState(false);
  const [isStopped, setIsStopped] = useState(false);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('12,x');
  const [network, setNetwork] = useState<'base' | 'solana'>('base');
  const [ids, setIds] = useState('');
  const [kind, setKind] = useState<'once' | 'reusable'>('once');
  return (
    <main id="main-content" className="mx-auto flex max-w-5xl flex-col gap-10 px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-semibold">Gallery</h1>
      <output className="text-sm text-muted-foreground">{event}</output>
      <Section title="Buttons">
        <div className="flex flex-wrap items-center gap-3">
          {BUTTONS.map((variant) => (
            <Button key={variant} variant={variant}>
              {variant}
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button size="sm">Small</Button>
          <Button size="lg">Large</Button>
          <Button size="icon" variant="outline" aria-label="Settings">
            <SettingsIcon />
          </Button>
          <Button size="icon-sm" variant="ghost" aria-label="Copy">
            <CopyIcon />
          </Button>
          <Button disabled>Disabled</Button>
          <Button
            busy={busy}
            onClick={() => {
              setBusy(true);
            }}
          >
            Save settings
          </Button>
          <Button variant="outline">
            <PlusIcon /> With an icon
          </Button>
        </div>
      </Section>
      <Section title="Badges">
        <div className="flex flex-wrap gap-2">
          {[...TONES, 'outline' as const].map((tone) => (
            <Badge key={tone} variant={tone}>
              {tone}
            </Badge>
          ))}
        </div>
      </Section>
      <Section title="Alerts">
        {TONES.map((tone) => (
          <Alert key={tone} variant={tone}>
            <AlertTitle>{tone} title</AlertTitle>
            <AlertDescription>Can&apos;t reach the Base network right now. The amount and the terms keep showing.</AlertDescription>
            <AlertActions>
              <Button size="sm" variant="outline">
                Change network source
              </Button>
            </AlertActions>
          </Alert>
        ))}
      </Section>
      <Section title="Cards">
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Default card</CardTitle>
              <CardDescription>With a description and an action.</CardDescription>
              <CardAction>
                <Button size="sm" variant="outline">
                  Edit
                </Button>
              </CardAction>
            </CardHeader>
            <CardContent>
              <p className="text-sm">Body text sits here.</p>
              <Skeleton className="h-4 w-2/3" />
            </CardContent>
            <CardFooter>
              <Button>Save</Button>
              <Button variant="ghost">Cancel</Button>
            </CardFooter>
          </Card>
          <Card size="sm">
            <CardHeader>
              <CardTitle>Small card</CardTitle>
              <CardDescription>For dense places.</CardDescription>
            </CardHeader>
            <CardContent>
              <Empty>
                <EmptyHeader>
                  <EmptyMedia>
                    <InboxIcon />
                  </EmptyMedia>
                  <EmptyTitle>No payments yet</EmptyTitle>
                  <EmptyDescription>Create a payment link and share it with a customer.</EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  <Button>Create a payment link</Button>
                </EmptyContent>
              </Empty>
            </CardContent>
          </Card>
        </div>
      </Section>
      <Section title="Form">
        <Card>
          <CardContent>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                setEvent('Form sent');
              }}
            >
              <FieldGroup>
                <TextField label="Business or display name" hint="Shown only to your team." value={name} onValueChange={setName} />
                <TextField
                  label="Amount"
                  kind="amount"
                  suffix="USDC"
                  value={amount}
                  onValueChange={setAmount}
                  {...(amount.includes('x') ? { error: 'Use digits and one decimal point.' } : {})}
                />
                <SelectField
                  label="Network"
                  value={network}
                  onValueChange={setNetwork}
                  options={[
                    { value: 'base', label: 'Base' },
                    { value: 'solana', label: 'Solana' },
                  ]}
                />
                <TextField label="Payment ids" kind="code" rows={3} value={ids} onValueChange={setIds} />
                <div className="flex flex-wrap gap-2">
                  <PasteButton onPaste={setIds} />
                </div>
                <ChoiceField
                  label="Kind of link"
                  value={kind}
                  onValueChange={setKind}
                  choices={[
                    { value: 'once', label: 'One payment', hint: 'For an order or an invoice.' },
                    { value: 'reusable', label: 'Reusable', hint: 'For a shop counter or a donation page.' },
                  ]}
                />
                <CheckboxField
                  label="Test networks only"
                  hint="Nothing here moves real money."
                  checked={isTest}
                  onCheckedChange={setIsTest}
                />
                <div className="flex flex-wrap gap-2">
                  <Button type="submit">Send the form</Button>
                  <Button variant="outline">Leave it</Button>
                </div>
              </FieldGroup>
            </form>
          </CardContent>
        </Card>
      </Section>
      <Section title="Table">
        <Card>
          <Table label="Payments">
            <TableHeader>
              <TableRow>
                <TableHead>Reference</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-end">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {['7W301-Z651K', '2QX80-11AB3', '9ZT55-PP0Q1'].map((ref) => (
                <TableRow key={ref}>
                  <TableCell className="font-mono">{ref}</TableCell>
                  <TableCell>
                    <Badge variant="success">Paid</Badge>
                  </TableCell>
                  <TableCell className="text-end tabular-nums">1,250.00 USDC</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      </Section>
      <Section title="Links, copying and text that opens">
        <p className="text-sm">
          A sentence with <Link href="/here">a link in this app</Link> and{' '}
          <ExternalLink href="https://example.org/">a link to another site</ExternalLink>.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <CopyButton value=" 25.00 USDC " label="Copy amount" />
          <CopyButton value="25.00" label="Copy amount" size="icon" variant="ghost" />
        </div>
        <Disclosure title="Wallet showed a warning?" className="rounded-xl border px-4">
          <p>Your wallet may warn that you&apos;ve never sent to this address.</p>
          <Disclosure title="What this warning says">
            <p>First time sending to this address.</p>
          </Disclosure>
        </Disclosure>
        <FactList>
          <Fact name="Network">Base</Fact>
          <Fact name="Read from">mainnet.base.org</Fact>
        </FactList>
      </Section>
      <Section title="Marks">
        <div className="flex flex-wrap items-center gap-4">
          <ZkpayLogo />
          {NETWORKS.map((item) => (
            <ChainMark key={item} network={item} className="size-8" />
          ))}
          {COINS.map((item) => (
            <AssetMark key={item} symbol={item} className="size-8" />
          ))}
          <NetworkBadge name="Base Sepolia" testnet />
        </div>
      </Section>
      <Section title="Payment">
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardContent>
              <AddressBlock address={EVM_ADDRESS} network="Base" caseSensitive={false} />
              <AddressBlock address={SOLANA_ADDRESS} network="Solana" caseSensitive label="Recipient address" copyable={false} />
              <AddressPlaceholder network="Base" characters={EVM_ADDRESS.length} />
              <IdText id={PAYMENT_ID} />
            </CardContent>
          </Card>
          <Card>
            <CardContent>
              <PaymentQr
                address={EVM_ADDRESS}
                requestUri={`ethereum:0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913@8453/transfer?address=${EVM_ADDRESS}&uint256=25000000`}
                caption="Scan with your wallet. Send exactly 25.00 USDC on Base."
              />
            </CardContent>
          </Card>
        </div>
      </Section>
      <Section title="Stop screen">
        {isStopped ? (
          <StopScreen heading="Don't pay" body="This link doesn't use the zkpay contract.">
            <Button variant="outline">Open the read-only record</Button>
          </StopScreen>
        ) : (
          <Button
            variant="outline"
            className="self-start"
            onClick={() => {
              setIsStopped(true);
            }}
          >
            Show the stop screen
          </Button>
        )}
      </Section>
      <Section title="Overlays">
        <div className="flex flex-wrap gap-3">
          <Dialog>
            <DialogTrigger render={<Button variant="outline" />}>Open the dialog</DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Payment details</DialogTitle>
                <DialogDescription>Everything this link says about the payment.</DialogDescription>
              </DialogHeader>
              <DialogBody>
                {Array.from({ length: 12 }, (_, index) => (
                  <p key={index} className="text-sm">
                    A paragraph that makes the dialog scroll, number {index + 1}.
                  </p>
                ))}
                <Button variant="outline">The last thing in the text</Button>
              </DialogBody>
              <DialogFooter>
                <CopyButton value="7W301-Z651K" label="Copy ref" />
              </DialogFooter>
            </DialogContent>
          </Dialog>
          <AlertDialog>
            <AlertDialogTrigger render={<Button variant="outline" />}>Open the confirm dialog</AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogTitle>Revoke this key?</AlertDialogTitle>
              <AlertDialogDescription>Software that uses it stops working at once.</AlertDialogDescription>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep it</AlertDialogCancel>
                <Button variant="destructive">Revoke key</Button>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          <Sheet>
            <SheetTrigger render={<Button variant="outline" size="icon" aria-label="Menu" />}>
              <MenuIcon />
            </SheetTrigger>
            <SheetContent>
              <SheetTitle className="p-4">Menu</SheetTitle>
            </SheetContent>
          </Sheet>
        </div>
      </Section>
    </main>
  );
}

interface EverythingProps {
  readonly event: string;
  readonly setEvent: (event: string) => void;
}

const LANGUAGES = { en: { strings: uiEn, direction: 'ltr' }, ar: { strings: uiAr, direction: 'rtl' } } as const;

export function Gallery(): ReactElement {
  const [locale, setLocale] = useState<keyof typeof LANGUAGES>('en');
  const [event, setEvent] = useState('Nothing yet');
  const { strings, direction } = LANGUAGES[locale];
  document.documentElement.dir = direction;
  document.documentElement.lang = locale;
  return (
    <UiProvider
      strings={strings}
      direction={direction}
      navigate={(href) => {
        setEvent(`Opened ${href}`);
      }}
    >
      <SkipLink />
      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
        <ZkpayLogo />
        <DisplaySettings
          language={{
            current: locale,
            onChange: setLocale,
            choices: [
              { value: 'en', label: 'English' },
              { value: 'ar', label: 'العربية' },
            ],
          }}
        />
      </header>
      <Everything event={event} setEvent={setEvent} />
      <AppFooter />
    </UiProvider>
  );
}
