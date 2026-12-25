import { Alert, AlertDescription, AlertTitle } from '@zkpay/ui/components/alert';
import { Button, buttonVariants } from '@zkpay/ui/components/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { CopyButton } from '@zkpay/ui/components/copy-button';
import { ExternalLink } from '@zkpay/ui/components/link';
import { AddressBlock } from '@zkpay/ui/payment/address-block';
import { IdText } from '@zkpay/ui/payment/id-text';
import { QrCode } from '@zkpay/ui/payment/qr-code';
import { InfoIcon, TriangleAlertIcon } from 'lucide-react';
import { PageHeading } from '../components/PageHeading.tsx';
import { SplitCard } from '../components/SplitCard.tsx';
import { usePayEnvironment } from '../environment.ts';
import { useLanguage, usePageTitle, type Language } from '../language.tsx';
import { coinName, formatMoney, isUnlisted } from '../money.ts';
import type { PaymentTerms } from '../pipeline.ts';
import type { CreatedLink } from './create-link.ts';
import { RegisterLink } from './RegisterLink.tsx';

/** A page that was opened from a file has no address that anybody else could open. */
function payerLink({ checkoutUrl }: CreatedLink['minted'], checkoutHref: string): string {
  return window.location.protocol === 'file:' ? checkoutUrl : new URL(checkoutHref, window.location.href).href;
}

function describe({ coin, decoded, display: { networkName } }: PaymentTerms, language: Language): string {
  const { create: text } = language.text;
  const { amount } = decoded.terms;
  if (amount !== undefined) return text.takes(formatMoney(amount, coin, language), networkName);
  return isUnlisted(coin) ? text.takesAnyToken(networkName) : text.takesAny(coinName(coin, language), networkName);
}

interface LinkReadyProps {
  readonly link: CreatedLink;
  readonly onAnother: () => void;
}

/** The page doesn't keep the new link, so everything else opens in another tab. */
export function LinkReady({ link, onAnother }: LinkReadyProps) {
  const language = useLanguage();
  const { create: text } = language.text;
  const { apiBaseUrl, href } = usePayEnvironment();
  const { minted, terms, isContract } = link;
  const { display } = terms;
  const checkoutHref = href(`/p/${minted.id}`);
  const url = payerLink(minted, checkoutHref);
  const isHosted = url === minted.checkoutUrl;
  usePageTitle(text.ready);

  const forwardLink = (
    <ExternalLink standalone href={href(`/x/${minted.id}`, { area: 'forward' })}>
      {text.openForward}
    </ExternalLink>
  );
  return (
    <div className="flex flex-col gap-6">
      <SplitCard
        side={
          <div className="flex flex-col items-center gap-3">
            <QrCode payload={isHosted ? url.toUpperCase() : url} ecc="M" caption={text.qrCaption} />
          </div>
        }
      >
        <div className="flex flex-col gap-2">
          <PageHeading takesFocus>{text.ready}</PageHeading>
          <p>
            {describe(terms, language)}
          </p>
        </div>
        {isContract ? (
          <Alert variant="warning">
            <TriangleAlertIcon />
            <AlertDescription className="text-foreground">{text.contractWarning}</AlertDescription>
          </Alert>
        ) : null}
        <AddressBlock
          address={minted.deposit.address}
          network={display.networkName}
          caseSensitive={terms.caseSensitive}
          copyable={false}
        />
        {apiBaseUrl === null || display.registryAsset === undefined ? (
          <Alert variant="info">
            <InfoIcon />
            <AlertTitle>{text.notForwarded}</AlertTitle>
            <AlertDescription className="text-foreground">
              <p>
                {text.notForwardedNext} {forwardLink}
              </p>
            </AlertDescription>
          </Alert>
        ) : (
          <RegisterLink apiBaseUrl={apiBaseUrl} link={link} asset={display.registryAsset} forwardLink={forwardLink} />
        )}
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <CopyButton value={url} label={text.copyLink} variant="default" size="lg" />
          <ExternalLink href={checkoutHref} className={buttonVariants({ variant: 'outline', size: 'lg' })}>
            {text.openCheckout}
          </ExternalLink>
        </div>
      </SplitCard>
      <Card>
        <CardHeader>
          <CardTitle>{text.id}</CardTitle>
          <CardDescription>{text.idHint}</CardDescription>
        </CardHeader>
        <CardContent className="items-start">
          <IdText id={minted.id} />
          <ExternalLink standalone href={href(`/x/${minted.id}`)}>
            {text.openRecord}
          </ExternalLink>
        </CardContent>
      </Card>
      <div>
        <Button variant="outline" onClick={onAnother}>
          {text.another}
        </Button>
      </div>
    </div>
  );
}
