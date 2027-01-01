import { isDetectedInFull, isPaid, type Payment } from '@zkpay/sdk';
import { useEffect, useRef } from 'react';
import type { PopupBridge, PopupEventType } from './popup-bridge.ts';

/** Tells the shop that opened the popup how the payment goes, each piece of news once. */
export function usePopupReports(bridge: PopupBridge | undefined, live: Payment | null): void {
  const reported = useRef(new Set<string>());
  useEffect(() => {
    if (bridge === undefined) return;
    const report = (type: PopupEventType, news: string = type): void => {
      if (reported.current.has(news)) return;
      reported.current.add(news);
      bridge.send(type, live);
    };

    report('ready');
    if (live === null) return;
    report('status', `${String(live.sequence)}:${live.status}`);
    if (isDetectedInFull(live) || live.status === 'seen') report('seen');
    if (isPaid(live)) report('paid');
  }, [bridge, live]);
}
