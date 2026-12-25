import type { ReactElement } from 'react';
import { ErrorBoundary } from '../components/ErrorBoundary.tsx';
import { Redirect } from '../components/Redirect.tsx';
import { useLocation, type RouteName } from '../router.ts';
import { AlreadyInTeamScreen } from './AlreadyInTeamScreen.tsx';
import { ApiKeysScreen } from './ApiKeysScreen.tsx';
import { DestinationHistoryScreen } from './DestinationHistoryScreen.tsx';
import { DestinationsScreen } from './DestinationsScreen.tsx';
import { ExceptionsScreen } from './ExceptionsScreen.tsx';
import { FirstPaymentScreen } from './FirstPaymentScreen.tsx';
import { ForwardsScreen } from './ForwardsScreen.tsx';
import { HomeScreen } from './HomeScreen.tsx';
import { LinksScreen } from './LinksScreen.tsx';
import { NewLinkScreen } from './NewLinkScreen.tsx';
import { NotFoundScreen } from './NotFoundScreen.tsx';
import { PaymentScreen } from './PaymentScreen.tsx';
import { PaymentSettingsScreen } from './PaymentSettingsScreen.tsx';
import { PaymentsScreen } from './PaymentsScreen.tsx';
import { RecoveryKitScreen } from './RecoveryKitScreen.tsx';
import { TeamScreen } from './TeamScreen.tsx';
import { WebhookScreen } from './WebhookScreen.tsx';
import { WebhooksScreen } from './WebhooksScreen.tsx';

const SCREENS: Readonly<Record<RouteName | 'notFound', () => ReactElement>> = {
  signIn: () => <Redirect to="home" />,
  onboarding: FirstPaymentScreen,
  home: HomeScreen,
  payments: PaymentsScreen,
  payment: PaymentScreen,
  forwards: ForwardsScreen,
  exceptions: ExceptionsScreen,
  links: LinksScreen,
  newLink: NewLinkScreen,
  webhooks: WebhooksScreen,
  webhook: WebhookScreen,
  apiKeys: ApiKeysScreen,
  destinations: DestinationsScreen,
  destinationHistory: DestinationHistoryScreen,
  team: TeamScreen,
  acceptInvite: AlreadyInTeamScreen,
  paymentSettings: PaymentSettingsScreen,
  recoveryKit: RecoveryKitScreen,
  notFound: NotFoundScreen,
};

/** The page of the address bar. Another payment, endpoint or mode starts it from the beginning. */
export function Screen(): ReactElement {
  const { name, id, testMode } = useLocation();
  const Found = SCREENS[name];
  return (
    <ErrorBoundary key={`${String(testMode)} ${name} ${id}`}>
      <Found />
    </ErrorBoundary>
  );
}
