import { parse } from '@zkpay/core';
import { Alert, AlertDescription } from '@zkpay/ui/components/alert';
import { Card, CardContent } from '@zkpay/ui/components/card';
import { CopyButton } from '@zkpay/ui/components/copy-button';
import { CopyValue } from '@zkpay/ui/components/copy-value';
import { ExternalLink } from '@zkpay/ui/components/link';
import { TriangleAlertIcon } from 'lucide-react';
import { BackLink } from '../components/BackLink.tsx';
import { PageHeading } from '../components/PageHeading.tsx';
import { usePayEnvironment } from '../environment.ts';
import { usePageTitle, useText } from '../language.tsx';
import { PAY_ADAPTERS, PAY_REGISTRY, addressUrl } from '../registry.ts';

interface AddressScreenProps {
  readonly family: string;
  readonly address: string;
}

function isValidAddressForFamily(family: string, address: string): boolean {
  const adapter = PAY_ADAPTERS.getByFamily(family);
  if (adapter !== undefined) {
    try {
      adapter.parseAddress(address);
      return true;
    } catch {
      return false;
    }
  }
  const parsed = parse(address);
  return parsed.kind === 'candidates' && parsed.items.some((item) => item.kind === 'address' && item.family === family);
}

export function AddressScreen({ family, address }: AddressScreenProps) {
  const { explorer: text } = useText();
  const { href } = usePayEnvironment();
  const isValid = isValidAddressForFamily(family, address);
  const networks = isValid ? PAY_REGISTRY.listNetworks({ family }) : [];
  usePageTitle(text.addressHeading);
  return (
    <div className="flex flex-col gap-2">
      <BackLink href={href('/x')}>{text.backToExplorer}</BackLink>
      <Card>
        <CardContent className="gap-6">
          <div className="flex flex-col gap-2">
            <PageHeading>{text.addressHeading}</PageHeading>
            {isValid ? (
              <p className="max-w-2xl text-pretty text-muted-foreground">{text.addressNext}</p>
            ) : null}
          </div>
          {isValid ? (
            <>
              <div className="flex flex-col items-start gap-3 rounded-xl border bg-muted p-4">
                <CopyValue long>{address}</CopyValue>
                <CopyButton value={address} label={text.copyAddress} />
              </div>
              {networks.length === 0 ? null : (
                <section className="flex flex-col gap-1 text-sm">
                  <h2 className="font-medium">{text.seeElsewhere}</h2>
                  <ul role="list" className="flex flex-wrap gap-x-5">
                    {networks.map(({ caip2, name }) => (
                      <li key={caip2} className="flex min-h-11 items-center">
                        <ExternalLink standalone href={addressUrl(caip2, address) ?? ''}>
                          {name}
                        </ExternalLink>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          ) : (
            <Alert role="alert" variant="destructive">
              <TriangleAlertIcon />
              <AlertDescription>{text.refused.notRecognised}</AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
