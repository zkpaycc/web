import { cn } from 'cn';
import {
  AlertTriangleIcon,
  ArrowLeftRightIcon,
  DownloadIcon,
  HomeIcon,
  KeyRoundIcon,
  LinkIcon,
  ReceiptIcon,
  SlidersHorizontalIcon,
  UsersIcon,
  WalletIcon,
  WebhookIcon,
  type LucideIcon,
} from 'lucide-react';
import type { ReactElement } from 'react';
import { AppLink } from '../components/AppLink.tsx';
import { useLocation, type RouteName } from '../router.ts';

interface NavigationItem {
  readonly to: RouteName;
  readonly label: string;
  readonly Icon: LucideIcon;
  readonly covers?: readonly RouteName[];
}

const SECTIONS: readonly { readonly title: string; readonly items: readonly NavigationItem[] }[] = [
  {
    title: 'Overview',
    items: [
      { to: 'home', label: 'Home', Icon: HomeIcon },
      { to: 'payments', label: 'Payments', Icon: ReceiptIcon, covers: ['payment'] },
      { to: 'forwards', label: 'Forwards', Icon: ArrowLeftRightIcon },
      { to: 'exceptions', label: 'Exceptions', Icon: AlertTriangleIcon },
    ],
  },
  {
    title: 'Accept payments',
    items: [{ to: 'links', label: 'Links', Icon: LinkIcon, covers: ['newLink'] }],
  },
  {
    title: 'Developers',
    items: [
      { to: 'webhooks', label: 'Webhooks', Icon: WebhookIcon, covers: ['webhook'] },
      { to: 'apiKeys', label: 'API keys', Icon: KeyRoundIcon },
    ],
  },
  {
    title: 'Settings',
    items: [
      {
        to: 'destinations',
        label: 'Destinations',
        Icon: WalletIcon,
        covers: ['destinationHistory'],
      },
      { to: 'team', label: 'Team', Icon: UsersIcon, covers: ['acceptInvite'] },
      { to: 'paymentSettings', label: 'Payment settings', Icon: SlidersHorizontalIcon },
      { to: 'recoveryKit', label: 'Recovery kit', Icon: DownloadIcon },
    ],
  },
];

export interface NavigationProps {
  readonly onNavigate?: () => void;
}

export function Navigation({ onNavigate }: NavigationProps): ReactElement {
  const { name } = useLocation();
  return (
    <nav className="flex flex-col gap-3 pb-3" aria-label="Dashboard">
      {SECTIONS.map(({ title, items }) => (
        <div key={title} className="flex flex-col gap-0.5">
          <span className="px-2.5 pb-0.5 text-xs font-medium text-muted-foreground">{title}</span>
          <ul role="list" className="flex flex-col gap-0.5">
            {items.map(({ to, label, Icon, covers = [] }) => {
              const isOpen = [to, ...covers].some((page) => page === name);
              return (
                <li key={to}>
                  <AppLink
                    to={to}
                    current={isOpen}
                    onClick={onNavigate}
                    className={cn(
                      'flex min-h-11 items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground aria-[current=page]:bg-accent aria-[current=page]:font-medium aria-[current=page]:text-accent-foreground md:min-h-8.5',
                    )}
                  >
                    <Icon className="size-4 shrink-0" />
                    <span className="truncate">{label}</span>
                  </AppLink>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
