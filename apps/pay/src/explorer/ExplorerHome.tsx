import { buttonVariants } from '@zkpay/ui/components/button';
import { Link } from '@zkpay/ui/components/link';
import { Note } from '../components/Note.tsx';
import { PageHeading } from '../components/PageHeading.tsx';
import { usePayEnvironment } from '../environment.ts';
import { usePageTitle, useText } from '../language.tsx';
import { LookupCard } from './LookupCard.tsx';
import { WatchList } from './watch/WatchList.tsx';

function MerchantMode() {
  const { watchList: text } = useText();
  const { href } = usePayEnvironment();
  usePageTitle(text.merchantMode);
  return (
    <>
      <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <PageHeading>{text.merchantMode}</PageHeading>
          <p className="max-w-xl text-pretty text-muted-foreground">{text.merchantModeNext}</p>
        </div>
        <Link href={href('/x')} className={buttonVariants({ variant: 'outline' })}>
          {text.leaveMerchantMode}
        </Link>
      </div>
      <WatchList canForward />
      <LookupCard isPageHeading={false} />
    </>
  );
}

function PublicMode() {
  const { explorer, watchList: text } = useText();
  const { href } = usePayEnvironment();
  usePageTitle(explorer.heading);
  return (
    <>
      <LookupCard isPageHeading />
      <WatchList canForward={false} />
      <Note>
        {text.merchantModeOffer} <Link href={href('/x', { mode: 'merchant' })}>{text.openMerchantMode}</Link>
      </Note>
    </>
  );
}

export function ExplorerHome({ isMerchantMode }: { readonly isMerchantMode: boolean }) {
  return <div className="flex flex-col gap-6">{isMerchantMode ? <MerchantMode /> : <PublicMode />}</div>;
}
