import { useCallback, useEffect, useMemo, useState } from 'react';
import { parsePayLocation, type PayRoute } from '../router.ts';

function readLocation(): Pick<Location, 'pathname' | 'hash'> {
  const { pathname, hash } = window.location;
  return { pathname, hash };
}

export interface PayLocation {
  readonly route: PayRoute;
  readonly isFragmentRoute: boolean;
  readonly navigate: (href: string) => void;
  /** Grows with every page that the visitor opened from this app, and not with "back". */
  readonly opened: number;
}

export function usePayLocation(): PayLocation {
  const [{ pathname, hash }, setLocation] = useState(readLocation);
  const [opened, setOpened] = useState(0);
  const { route, isMirrorFragment, canonicalHref } = useMemo(() => parsePayLocation(pathname, hash), [pathname, hash]);

  useEffect(() => {
    if (canonicalHref !== undefined) window.history.replaceState(null, '', canonicalHref);
  }, [canonicalHref]);

  useEffect(() => {
    const follow = (): void => {
      setLocation(readLocation());
    };
    window.addEventListener('popstate', follow);
    window.addEventListener('hashchange', follow);
    return () => {
      window.removeEventListener('popstate', follow);
      window.removeEventListener('hashchange', follow);
    };
  }, []);

  const navigate = useCallback((href: string) => {
    window.history.pushState(null, '', href);
    setLocation(readLocation());
    setOpened((count) => count + 1);
  }, []);

  return { route, isFragmentRoute: isMirrorFragment, navigate, opened };
}
