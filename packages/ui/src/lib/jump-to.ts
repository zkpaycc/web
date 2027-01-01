import type { SyntheticEvent } from 'react';
import { focusTarget } from '@zkpay/ui/lib/focus-target';

/** Following a link would replace the fragment, where an app can keep its screen. */
export function jumpTo(targetId: string, event: SyntheticEvent): void {
  const target = document.getElementById(targetId);
  if (target === null) return;
  event.preventDefault();
  focusTarget(target);
  target.scrollIntoView();
}
