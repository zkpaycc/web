import { buttonVariants } from '@zkpay/ui/components/button';
import { Card, CardContent } from '@zkpay/ui/components/card';
import { Link } from '@zkpay/ui/components/link';
import { usePayEnvironment } from '../environment.ts';
import { usePageTitle, useText } from '../language.tsx';

/** For the links to several payments at once that some sellers shared on test networks. */
export function UnsupportedOrderScreen() {
  const { order: text } = useText();
  const { href } = usePayEnvironment();
  usePageTitle(text.heading);
  return (
    <Card>
      <CardContent className="items-start text-pretty">
        <h1 className="text-2xl font-semibold text-balance">{text.heading}</h1>
        <p>{text.next}</p>
        <p className="text-sm text-muted-foreground">{text.alreadyPaid}</p>
        <Link href={href('/x')} className={buttonVariants({ variant: 'outline' })}>
          {text.openExplorer}
        </Link>
      </CardContent>
    </Card>
  );
}
