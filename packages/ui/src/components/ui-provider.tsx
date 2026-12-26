import { DirectionProvider } from '@base-ui/react/direction-provider';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export interface UiStrings {
  readonly close: string;
  readonly skipToContent: string;
  readonly opensInNewTab: string;

  readonly copy: string;
  readonly copied: string;
  readonly copiedValue: (label: string) => string;
  readonly copyByHand: string;
  readonly paste: string;
  readonly pasteByHand: string;
  readonly showAll: string;
  readonly showLess: string;

  readonly displaySettings: {
    readonly title: string;
    readonly language: string;
    readonly theme: string;
    readonly themes: Readonly<Record<'system' | 'light' | 'dark', string>>;
    readonly textSize: string;
    readonly moreContrast: string;
    readonly moreContrastHint: string;
  };

  readonly footer: {
    readonly seedPhrase: string;
    readonly terms: string;
    readonly privacy: string;
    readonly support: string;
  };

  readonly testnet: string;
  readonly addressLabel: (network: string) => string;
  readonly copyAddress: (network: string) => string;
  readonly checkMarkedGroup: (group: string) => string;
  readonly checkingAddress: string;
  readonly spellAddress: (groups: readonly string[], markedIndex: number, caseSensitive: boolean) => string;
  readonly idLength: (characters: number) => string;
  readonly qrContents: string;
  readonly qrTrouble: string;
  readonly qrAddressOnly: string;
  readonly qrFullRequest: string;
  readonly qrTooLarge: string;
}

interface Ui {
  readonly strings: UiStrings;
  readonly navigate: ((href: string) => void) | undefined;
  readonly announce: (message: string) => void;
}

interface Announcement {
  readonly number: number;
  readonly message: string;
}

const NOTHING_SAID: Announcement = { number: 0, message: '' };

const UiContext = createContext<Ui | null>(null);
/** Apart from the rest, so that an announcement doesn't draw every link and button again. */
const AnnouncementContext = createContext(NOTHING_SAID);

function useUi(): Ui {
  const ui = useContext(UiContext);
  if (ui === null) throw new Error('This component needs a <UiProvider> around it');
  return ui;
}

/**
 * Makes a screen reader say what the app announces. The page has one and an open dialog another, because
 * browsers hide the rest of the page from screen readers while a dialog is open.
 */
function LiveRegion() {
  const { number, message } = useContext(AnnouncementContext);
  const [saidBefore] = useState(number);
  return (
    <div
      data-slot="live-region"
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="sr-only select-none"
    >
      {/* Every announcement is a new element, because a text that stays the same is not said again. */}
      {number === saidBefore ? null : <span key={number}>{message}</span>}
    </div>
  );
}

interface UiProviderProps {
  readonly strings: UiStrings;
  readonly direction?: 'ltr' | 'rtl';
  readonly navigate?: (href: string) => void;
  readonly children: ReactNode;
}

function UiProvider({ strings, direction = 'ltr', navigate, children }: UiProviderProps) {
  const [announcement, setAnnouncement] = useState(NOTHING_SAID);

  const announce = useCallback((message: string) => {
    setAnnouncement(({ number }) => ({ number: number + 1, message }));
  }, []);

  const ui = useMemo(() => ({ strings, navigate, announce }), [strings, navigate, announce]);

  return (
    <DirectionProvider direction={direction}>
      <UiContext value={ui}>
        <AnnouncementContext value={announcement}>
          {children}
          <LiveRegion />
        </AnnouncementContext>
      </UiContext>
    </DirectionProvider>
  );
}

const useUiStrings = (): UiStrings => useUi().strings;
const useNavigate = (): Ui['navigate'] => useUi().navigate;
const useAnnounce = (): Ui['announce'] => useUi().announce;

/**
 * Says a message that the page shows, whenever it appears or changes. A message in a live region of its own would
 * stay silent, because a screen reader only follows the regions that were there before their text.
 */
function useSpoken(message: string | undefined): void {
  const announce = useAnnounce();
  useEffect(() => {
    if (message !== undefined) announce(message);
  }, [message, announce]);
}

export { LiveRegion, UiProvider, useAnnounce, useNavigate, useSpoken, useUiStrings };
