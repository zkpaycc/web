import { useEffect, useRef, type RefObject } from 'react';
import { focusTarget } from '@zkpay/ui/lib/focus-target';

/**
 * A button that goes away with the alert around it takes the focus along, and a keyboard starts over at the top of
 * the page. The element that gets this ref takes the focus instead.
 */
export function useFocusAfterAlert(hasAlert: boolean): RefObject<HTMLDivElement | null> {
  const successor = useRef<HTMLDivElement>(null);
  const hadAlert = useRef(hasAlert);
  useEffect(() => {
    const isFocusLost = document.activeElement === document.body;
    if (hadAlert.current && !hasAlert && isFocusLost && successor.current !== null) focusTarget(successor.current);
    hadAlert.current = hasAlert;
  }, [hasAlert]);
  return successor;
}
