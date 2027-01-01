import { useEffect, useEffectEvent, useState } from 'react';
import type { ShopExit } from './shop-exit.ts';

const SECOND = 1_000;

interface AutoReturnOptions {
  readonly exit: ShopExit | undefined;
  readonly seconds: number;
  /** A payment that was done when the page opened is a receipt, which nobody should be sent away from. */
  readonly wasDoneAtOpen: boolean | undefined;
}

export interface AutoReturn {
  readonly secondsLeft: number | undefined;
  readonly stay: () => void;
}

export function useAutoReturn({ exit, seconds, wasDoneAtOpen }: AutoReturnOptions): AutoReturn {
  const [isOver, setIsOver] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number>();
  const isCounting = exit?.isDone === true && wasDoneAtOpen === false && seconds > 0 && !isOver;
  const leave = useEffectEvent(() => exit?.leave());

  useEffect(() => {
    if (!isCounting) return undefined;
    const endsAt = Date.now() + seconds * SECOND;
    const timer = window.setInterval(() => {
      const left = Math.round((endsAt - Date.now()) / SECOND);
      setSecondsLeft(left);
      if (left > 0) return;
      setIsOver(true);
      leave();
    }, SECOND);
    return () => {
      window.clearInterval(timer);
    };
  }, [isCounting, seconds]);

  return {
    secondsLeft: isCounting ? (secondsLeft ?? seconds) : undefined,
    stay: () => {
      setIsOver(true);
    },
  };
}
