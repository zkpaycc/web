import { buttonVariants } from '@zkpay/ui/components/button';
import { Link } from '@zkpay/ui/components/link';
import type { ReactNode } from 'react';
import { usePayEnvironment } from '../environment.ts';
import { usePageTitle, useText } from '../language.tsx';
import { LookupCard } from './LookupCard.tsx';
import { WatchList } from './watch/WatchList.tsx';

function Stack({ children }: { readonly children: ReactNode }) {
  return <div className="flex flex-col gap-6">{children}</div>;
}

function MerchantMode() {
  const { watchList: text } = useText();
  const { href } = usePayEnvironment();
  usePageTitle(text.merchantMode);
  return (
    <Stack>
      <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold">{text.merchantMode}</h1>
          <p className="max-w-xl text-pretty text-muted-foreground">{text.merchantModeNext}</p>
        </div>
        <Link href={href('/x')} className={buttonVariants({ variant: 'outline' })}>
          {text.leaveMerchantMode}
        </Link>
      </div>
      <WatchList canForward />
      <LookupCard isPageHeading={false} />
    </Stack>
  );
}

function PublicMode() {
  const { explorer, watchList: text } = useText();
  const { href } = usePayEnvironment();
  usePageTitle(explorer.heading);
  return (
    <Stack>
      <LookupCard isPageHeading />
      <WatchList canForward={false} />
      <p className="text-sm text-pretty text-muted-foreground">
        {text.merchantModeOffer} <Link href={href('/x', { mode: 'merchant' })}>{text.openMerchantMode}</Link>
      </p>
    </Stack>
  );
}

export function ExplorerHome({ isMerchantMode }: { readonly isMerchantMode: boolean }) {
  return isMerchantMode ? <MerchantMode /> : <PublicMode />;
}
