import { AppFooter } from '@zkpay/ui/components/app-footer';
import { SkipLink } from '@zkpay/ui/components/skip-link';
import { focusTarget } from '@zkpay/ui/lib/focus-target';
import { cn } from 'cn';
import { lazy, useEffect, useMemo, useRef, useState } from 'react';
import { isHosted } from './buildMode.ts';
import { CheckoutScreen } from './checkout/CheckoutScreen.tsx';
import { OpeningScreen } from './checkout/OpeningScreen.tsx';
import { PayEnvironmentContext, type PayEnvironment } from './environment.ts';
import { ENGLISH, LanguageProvider, type LoadedLanguage } from './language.tsx';
import type { PipelineOptions } from './pipeline.ts';
import { formatPayHref, isCheckoutPage, type PayRoute } from './router.ts';
import { getRpcUrlsForNetwork, hostOf, saveCustomRpcUrl, type RpcOverrides } from './rpc.ts';
import { Header } from './shell/Header.tsx';
import { LoadBoundary } from './shell/LoadBoundary.tsx';
import { usePayLocation } from './shell/use-pay-location.ts';

const ExplorerScreen = lazy(() => import('./explorer/ExplorerScreen.tsx'));
const CreateScreen = lazy(() => import('./create/CreateScreen.tsx'));
const SourcePicker = lazy(() => import('./shell/SourcePicker.tsx'));

interface ScreenProps {
  readonly route: PayRoute;
  readonly opened: number;
}

function Screen({ route, opened, onNavigate }: ScreenProps & { readonly onNavigate: (href: string) => void }) {
  switch (route.kind) {
    case 'pay':
      return <CheckoutScreen idText={route.id} state={route.state} onNavigate={onNavigate} />;
    case 'opening':
      return <OpeningScreen isPopup={route.state.mode === 'popup'} />;
    case 'create':
      return <CreateScreen key={opened} />;
    default:
      return <ExplorerScreen route={route} />;
  }
}

function hostedUrl(name: 'VITE_API_URL' | 'VITE_REALTIME_URL'): string | null {
  const url: unknown = import.meta.env[name];
  return isHosted() && typeof url === 'string' ? url : null;
}

const API_URL = hostedUrl('VITE_API_URL');
const REALTIME_URL = hostedUrl('VITE_REALTIME_URL');
const NO_OPTIONS: PipelineOptions = {};

const LOADING_CLASSES = 'has-data-[slot=skeleton]:min-h-dvh';

interface SourceChange {
  readonly caip2: string;
  readonly refusedHosts: readonly string[];
}

export interface PayAppProps {
  readonly language?: LoadedLanguage;
  readonly apiBaseUrl?: string | null;
  readonly realtimeBaseUrl?: string | null;
  readonly options?: PipelineOptions;
}

export function PayApp({
  language = ENGLISH,
  apiBaseUrl = API_URL,
  realtimeBaseUrl = REALTIME_URL,
  options = NO_OPTIONS,
}: PayAppProps) {
  const { route, isFragmentRoute, navigate, opened } = usePayLocation();
  const [chosenRpcs, setChosenRpcs] = useState<RpcOverrides>({});
  const [sourceChange, setSourceChange] = useState<SourceChange>();
  const main = useRef<HTMLElement>(null);
  const hasFragmentLinks = !isHosted() || isFragmentRoute;
  const isCheckout = isCheckoutPage(route.kind);
  const isPopup = route.kind === 'pay' && route.state.mode === 'popup';

  useEffect(() => {
    if (opened === 0) return;
    focusTarget(main.current);
    window.scrollTo(0, 0);
  }, [opened]);

  const environment = useMemo(
    (): PayEnvironment => ({
      apiBaseUrl,
      realtimeBaseUrl,
      fetchFn: options.fetchFn ?? globalThis.fetch,
      isPopup,
      options: { rpcOverrideUrls: chosenRpcs, ...options },
      href: (path, state) => formatPayHref(path, state, hasFragmentLinks),
      changeSource: (caip2, refusedHosts = []) => {
        setSourceChange({ caip2, refusedHosts });
      },
    }),
    [apiBaseUrl, realtimeBaseUrl, options, chosenRpcs, hasFragmentLinks, isPopup],
  );

  const sources =
    sourceChange === undefined
      ? []
      : getRpcUrlsForNetwork(sourceChange.caip2, chosenRpcs).filter(
          (url) => !sourceChange.refusedHosts.includes(hostOf(url)),
        );
  const chooseSource = (url: string): void => {
    if (sourceChange === undefined) return;
    const { caip2, refusedHosts } = sourceChange;
    saveCustomRpcUrl(caip2, url, refusedHosts);
    setChosenRpcs((chosen) => ({ ...chosen, [caip2]: [url, ...sources] }));
    setSourceChange(undefined);
  };

  return (
    <LanguageProvider initial={language} navigate={navigate}>
      <PayEnvironmentContext value={environment}>
        <div className={cn('flex min-h-dvh flex-col', isCheckout && 'bg-ambient-surface bg-size-[100%_44rem] bg-no-repeat')}>
          <SkipLink />
          <Header route={route.kind} />
          <main
            ref={main}
            id="main-content"
            className={cn(
              'mx-auto w-full flex-1 px-4 py-6 outline-none sm:px-6',
              isCheckout ? 'max-w-4xl sm:py-8' : 'max-w-4xl sm:py-10',
              LOADING_CLASSES,
            )}
          >
            <LoadBoundary loading={null} failed={sourceChange === undefined ? null : undefined}>
              <SourcePicker
                caip2={sourceChange?.caip2}
                urls={sources}
                onChoose={chooseSource}
                onClose={() => {
                  setSourceChange(undefined);
                }}
              />
            </LoadBoundary>
            <LoadBoundary key={route.kind}>
              <Screen route={route} opened={opened} onNavigate={navigate} />
            </LoadBoundary>
          </main>
          {isHosted() ? <AppFooter className="max-w-4xl pb-[max(1.5rem,env(safe-area-inset-bottom))]" /> : null}
        </div>
      </PayEnvironmentContext>
    </LanguageProvider>
  );
}
