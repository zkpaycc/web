import type { ReactElement } from 'react';
import { AppLink } from '../components/AppLink.tsx';
import { Page } from '../components/Page.tsx';

export function NotFoundScreen(): ReactElement {
  return (
    <Page title="There is no such page">
      <p>The link may be old, or a part of it is missing.</p>
      <div>
        <AppLink to="home" buttonVariant="primary">
          Go to Home
        </AppLink>
      </div>
    </Page>
  );
}
