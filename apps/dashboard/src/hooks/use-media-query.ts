import { useSyncExternalStore } from 'react';

const DESKTOP_MEDIA = '(min-width: 768px)';

function subscribe(onChange: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => undefined;
  }
  const media = window.matchMedia(DESKTOP_MEDIA);
  if (typeof media.addEventListener !== 'function') return () => undefined;
  media.addEventListener('change', onChange);
  return () => {
    media.removeEventListener('change', onChange);
  };
}

function getSnapshot(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
  const media = window.matchMedia(DESKTOP_MEDIA);
  return typeof media.addEventListener === 'function' ? media.matches : true;
}

/** True from Tailwind's `md` breakpoint up; defaults to true when matchMedia is stubbed (jsdom). */
export function useIsDesktop(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, () => true);
}
