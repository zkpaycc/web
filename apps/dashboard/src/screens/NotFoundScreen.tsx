import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@zkpay/ui/components/empty';
import { CompassIcon } from 'lucide-react';
import type { ReactElement } from 'react';
import { AppLink } from '../components/AppLink.tsx';
import { Page } from '../components/Page.tsx';

export function NotFoundScreen(): ReactElement {
  return (
    <Page title="There is no such page">
      <Empty>
        <EmptyHeader>
          <EmptyMedia>
            <CompassIcon />
          </EmptyMedia>
          <EmptyTitle>Page not found</EmptyTitle>
          <EmptyDescription>The link may be old, or a part of it is missing.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <AppLink to="home" buttonVariant="default">
            Go to Home
          </AppLink>
        </EmptyContent>
      </Empty>
    </Page>
  );
}
