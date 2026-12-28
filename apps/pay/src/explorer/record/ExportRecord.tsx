import { Card, CardContent } from '@zkpay/ui/components/card';
import { CopyValue } from '@zkpay/ui/components/copy-value';
import { Fact, FactList } from '@zkpay/ui/components/fact-list';
import { Spinner } from '@zkpay/ui/components/spinner';
import { drawQr } from '@zkpay/ui/lib/draw-qr';
import { IdText } from '@zkpay/ui/payment/id-text';
import { QrImage } from '@zkpay/ui/payment/qr-image';
import { useMemo } from 'react';
import { BackLink } from '../../components/BackLink.tsx';
import { DownloadButton } from '../../components/DownloadButton.tsx';
import { PageHeading } from '../../components/PageHeading.tsx';
import { usePayEnvironment } from '../../environment.ts';
import { usePageTitle, useText } from '../../language.tsx';
import type { PaymentTerms } from '../../pipeline.ts';

interface ExportRecordProps {
  readonly terms: PaymentTerms;
  readonly address: string | undefined;
  readonly isChecking: boolean;
}

/** Upper case makes the code smaller, and ids allow it. */
export function ExportRecord({ terms, address, isChecking }: ExportRecordProps) {
  const { record: text, details } = useText();
  const { href } = usePayEnvironment();
  const { id, paymentRef: ref, digestHex: digest, display } = terms;
  const drawing = useMemo(() => drawQr(id.toUpperCase(), 'M'), [id]);
  usePageTitle(text.exportHeading);
  const file = { version: 1, id, ref, digest, network: display.caip2, address: address ?? null };
  return (
    <div className="flex flex-col gap-2">
      <BackLink href={href(`/x/${id}`)}>{text.back}</BackLink>
      <Card>
        <CardContent className="gap-6">
          <div className="flex flex-col gap-2">
            <PageHeading>{text.exportHeading}</PageHeading>
            <p className="max-w-2xl text-pretty text-muted-foreground">{text.exportCaption}</p>
          </div>
          <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-[15rem_minmax(0,1fr)]">
            <QrImage drawing={drawing} label={text.exportCode} className="mx-auto" />
            <FactList>
              <Fact name={text.ref}>
                <CopyValue>{ref}</CopyValue>
              </Fact>
              <Fact name={text.digest}>
                <CopyValue long>{digest}</CopyValue>
              </Fact>
              <Fact name={text.id}>
                <IdText id={id} />
              </Fact>
            </FactList>
          </div>
          {isChecking ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Spinner />
              {details.contractChecking}
            </p>
          ) : (
            <div>
              <DownloadButton
                variant="default"
                label={text.download}
                fileName={`zkpay-${ref}`}
                fileType="json"
                content={() => `${JSON.stringify(file, null, 2)}\n`}
              />
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
