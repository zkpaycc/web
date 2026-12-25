import { Icon, type IconName } from '@zkpay/ui';
import type { ReactElement } from 'react';
import { AppLink } from '../components/AppLink.tsx';
import { useLocation, type RouteName } from '../router.ts';

interface NavigationItem {
  readonly to: RouteName;
  readonly label: string;
  readonly icon: IconName;
  /** Pages below this one. They have no item of their own. */
  readonly covers?: readonly RouteName[];
}

const SECTIONS: readonly { readonly title: string; readonly items: readonly NavigationItem[] }[] = [
  {
    title: 'Overview',
    items: [
      { to: 'home', label: 'Home', icon: 'home' },
      { to: 'payments', label: 'Payments', icon: 'receipt', covers: ['payment'] },
      { to: 'forwards', label: 'Forwards', icon: 'swap' },
      { to: 'exceptions', label: 'Exceptions', icon: 'alert' },
    ],
  },
  {
    title: 'Accept payments',
    items: [{ to: 'links', label: 'Links', icon: 'link', covers: ['newLink'] }],
  },
  {
    title: 'Developers',
    items: [
      { to: 'webhooks', label: 'Webhooks', icon: 'webhook', covers: ['webhook'] },
      { to: 'apiKeys', label: 'API keys', icon: 'key' },
    ],
  },
  {
    title: 'Settings',
    items: [
      {
        to: 'destinations',
        label: 'Destinations',
        icon: 'wallet',
        covers: ['destinationHistory'],
      },
      { to: 'team', label: 'Team', icon: 'users', covers: ['acceptInvite'] },
      { to: 'paymentSettings', label: 'Payment settings', icon: 'settings' },
      { to: 'recoveryKit', label: 'Recovery kit', icon: 'download' },
    ],
  },
];

export function Navigation(): ReactElement {
  const { name } = useLocation();
  return (
    <nav className="zk-dash-nav" aria-label="Dashboard">
      {SECTIONS.flatMap(({ title, items }) => [
        <span key={title} className="zk-dash-nav__section">
          {title}
        </span>,
        ...items.map(({ to, label, icon, covers = [] }) => {
          const isOpen = [to, ...covers].some((page) => page === name);
          return (
            <AppLink
              key={to}
              to={to}
              current={isOpen}
              className={`zk-dash-nav__item${isOpen ? ' zk-dash-nav__item--active' : ''}`}
            >
              <Icon name={icon} className="zk-icon--sm" />
              <span>{label}</span>
            </AppLink>
          );
        }),
      ])}
    </nav>
  );
}
