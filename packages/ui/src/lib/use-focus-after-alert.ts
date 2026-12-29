import { useLayoutEffect, useRef, type RefObject } from 'react';
import { focusTarget } from '@zkpay/ui/lib/focus-target';

/** A button that goes away with its alert takes the focus along, and a keyboard starts over at the top of the page. */
export function useFocusAfterAlert(hasAlert: boolean): RefObject<HTMLDivElement | null> {
  const successor = useRef<HTMLDivElement>(null);
  const hadAlert = useRef(hasAlert);
  useLayoutEffect(() => {
    const isFocusLost = document.activeElement === document.body;
    if (hadAlert.current && !hasAlert && isFocusLost) focusTarget(successor.current);
    hadAlert.current = hasAlert;
  }, [hasAlert]);
  return successor;
}
