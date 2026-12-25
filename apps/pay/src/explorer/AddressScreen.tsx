import { Card, CardContent } from '@zkpay/ui/components/card';
import { CopyButton } from '@zkpay/ui/components/copy-button';
import { CopyValue } from '@zkpay/ui/components/copy-value';
import { ExternalLink } from '@zkpay/ui/components/link';
import { BackLink } from '../components/BackLink.tsx';
import { usePayEnvironment } from '../environment.ts';
import { usePageTitle, useText } from '../language.tsx';
import { PAY_REGISTRY, addressUrl } from '../registry.ts';

interface AddressScreenProps {
  readonly family: string;
  readonly address: string;
}

export function AddressScreen({ family, address }: AddressScreenProps) {
  const { explorer: text } = useText();
  const { href } = usePayEnvironment();
  const networks = PAY_REGISTRY.getSnapshot().networks.filter((network) => network.family === family);
  usePageTitle(text.addressHeading);
  return (
    <div className="flex flex-col gap-2">
      <BackLink href={href('/x')}>{text.backToExplorer}</BackLink>
      <Card>
        <CardContent className="gap-6">
          <div className="flex flex-col gap-2">
            <h1 className="text-2xl font-semibold">{text.addressHeading}</h1>
            <p className="max-w-2xl text-pretty text-muted-foreground">{text.addressNext}</p>
          </div>
          <div className="flex flex-col items-start gap-3 rounded-xl border bg-muted p-4">
            <CopyValue className="break-all">{address}</CopyValue>
            <CopyButton value={address} label={text.copyAddress} />
          </div>
          {networks.length === 0 ? null : (
            <section className="flex flex-col gap-1 text-sm">
              <h2 className="font-medium">{text.seeElsewhere}</h2>
              <ul className="flex flex-wrap gap-x-5">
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
        </CardContent>
      </Card>
    </div>
  );
}
