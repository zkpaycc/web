import { createContext, useCallback, useContext, useState, type ReactElement, type ReactNode } from 'react';

/**
 * Required strings contract passed into `@zkpay/ui` from the host app (`design-system.md`).
 * `@zkpay/ui` NEVER imports `@zkpay/i18n`, keeping components pure and independently testable.
 */
export interface StatusCopyContract {
  readonly heading: string;
  readonly happened: string;
  readonly safe: string;
  readonly now: string;
}

export interface UiStringsContract {
  readonly addressLabel: (networkName: string) => string;
  readonly copyAddress: (networkName: string) => string;
  readonly copyAmount: string;
  readonly copyValue: string;
  readonly copied: string;
  readonly copyFallback: string;
  readonly paste: string;
  readonly pasteFallback: string;
  readonly showAll: string;
  readonly showLess: string;
  readonly revealAddress: string;
  readonly pendingAddress: string;
  readonly close: string;
  readonly opensInNewTab: string;
  readonly spellAddress: (
    groups: readonly string[],
    markedIndex: number,
    caseSensitive: boolean,
  ) => string;
  readonly qrContents: string;
  readonly qrFallbackToggle: string;
  readonly qrRestoreUriToggle: string;
  readonly routeBadge: string;
  readonly routeBadgeInfo: string;
  readonly routeHeaderPrefix: string;
  readonly destinationDoNotSendNote: string;
  readonly recipientAddressLabel: string;
  readonly paymentDetailsTitle: string;
  readonly testnetBadge: string;
  readonly unknownTokenPrefix: string;
  readonly skipToContent: string;
  readonly terms: string;
  readonly privacy: string;
  readonly support: string;
  readonly neverAsksForSeedPhrase: string;
  readonly unknownStatus: {
    readonly heading: (status: string) => string;
    readonly happened: string;
    readonly safe: string;
    readonly now: string;
  };
  readonly statuses: Readonly<Record<string, StatusCopyContract>>;
  readonly stops: {
    readonly damaged: { readonly heading: string; readonly body: string };
    readonly mixedCase: { readonly heading: string; readonly body: string };
    readonly anchorFailed: { readonly heading: string; readonly body: string };
    readonly addressMismatch: (source: string) => { readonly heading: string; readonly body: string };
    readonly unsupported: { readonly heading: string; readonly body: string };
    readonly unknownTerm: { readonly heading: string; readonly body: string };
  };
}

interface UiContextValue {
  readonly strings: UiStringsContract;
  readonly announce: (message: string) => void;
  readonly announced: string;
}

const UiContext = createContext<UiContextValue | null>(null);

export interface UiProviderProps {
  readonly strings: UiStringsContract;
  readonly children: ReactNode;
}

/**
 * Makes a screen reader say what the app announces (`WCAG 4.1.3`). The page has one, and an open `Dialog` another,
 * because browsers hide the rest of the page from screen readers.
 */
export function LiveRegion(): ReactElement {
  return (
    <div role="status" aria-live="polite" aria-atomic="true" className="zk-sr-only">
      {useContext(UiContext)?.announced}
    </div>
  );
}

export function UiProvider({ strings, children }: UiProviderProps): ReactElement {
  const [announced, setAnnounced] = useState('');

  const announce = useCallback((message: string) => {
    setAnnounced('');
    queueMicrotask(() => {
      setAnnounced(message);
    });
  }, []);

  return (
    <UiContext.Provider value={{ strings, announce, announced }}>
      {children}
      <LiveRegion />
    </UiContext.Provider>
  );
}

export function useUiStrings(): UiStringsContract {
  const ctx = useContext(UiContext);
  if (ctx === null) {
    throw new Error('useUiStrings must be called inside <UiProvider>');
  }
  return ctx.strings;
}

export function useAnnounce(): (message: string) => void {
  const ctx = useContext(UiContext);
  if (ctx === null) {
    return () => {};
  }
  return ctx.announce;
}
