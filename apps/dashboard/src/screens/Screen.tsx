import { lazy, Suspense, type ComponentType, type ReactElement } from 'react';
import { ErrorBoundary } from '../components/ErrorBoundary.tsx';
import { LoadingNote } from '../components/Loaded.tsx';
import { Redirect } from '../components/Redirect.tsx';
import { useLocation, type RouteName } from '../router.ts';
import { AlreadyInTeamScreen } from './AlreadyInTeamScreen.tsx';
import { FirstPaymentScreen } from './FirstPaymentScreen.tsx';
import { HomeScreen } from './HomeScreen.tsx';
import { NotFoundScreen } from './NotFoundScreen.tsx';

const SCREENS: Readonly<Record<RouteName | 'notFound', ComponentType>> = {
  signIn: () => <Redirect to="home" />,
  onboarding: FirstPaymentScreen,
  home: HomeScreen,
  payments: lazy(() => import('./PaymentsScreen.tsx')),
  payment: lazy(() => import('./PaymentScreen.tsx')),
  forwards: lazy(() => import('./ForwardsScreen.tsx')),
  exceptions: lazy(() => import('./ExceptionsScreen.tsx')),
  links: lazy(() => import('./LinksScreen.tsx')),
  newLink: lazy(() => import('./NewLinkScreen.tsx')),
  webhooks: lazy(() => import('./WebhooksScreen.tsx')),
  webhook: lazy(() => import('./WebhookScreen.tsx')),
  apiKeys: lazy(() => import('./ApiKeysScreen.tsx')),
  destinations: lazy(() => import('./DestinationsScreen.tsx')),
  destinationHistory: lazy(() => import('./DestinationHistoryScreen.tsx')),
  team: lazy(() => import('./TeamScreen.tsx')),
  acceptInvite: AlreadyInTeamScreen,
  paymentSettings: lazy(() => import('./PaymentSettingsScreen.tsx')),
  recoveryKit: lazy(() => import('./RecoveryKitScreen.tsx')),
  notFound: NotFoundScreen,
};

export function Screen(): ReactElement {
  const { name, id, testMode } = useLocation();
  const Found = SCREENS[name];
  return (
    <ErrorBoundary key={`${String(testMode)} ${name} ${id}`}>
      <Suspense fallback={<LoadingNote />}>
        <Found />
      </Suspense>
    </ErrorBoundary>
  );
}
