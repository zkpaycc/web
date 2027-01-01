import { useEffect, useEffectEvent, useState } from 'react';
import { useText } from '../language.tsx';
import type { ShopExit } from './shop-exit.ts';

const SECOND = 1_000;

interface AutoReturnOptions {
  readonly exit: ShopExit | undefined;
  readonly seconds: number;
  /** A payment that was done when the page opened is a receipt, which nobody should be sent away from. */
  readonly wasDoneAtOpen: boolean | undefined;
}

export interface AutoReturn {
  readonly countdown: string | undefined;
  readonly stay: () => void;
}

export function useAutoReturn({ exit, seconds, wasDoneAtOpen }: AutoReturnOptions): AutoReturn {
  const { fastReturn: text } = useText();
  const [isOver, setIsOver] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number>();
  const isCounting = exit?.isDone === true && wasDoneAtOpen === false && seconds > 0 && !isOver;
  const leave = useEffectEvent(() => exit?.leave());

  useEffect(() => {
    if (!isCounting) return undefined;
    const endsAt = Date.now() + seconds * SECOND;
    const end = (): void => {
      window.clearInterval(timer);
      setIsOver(true);
    };
    const timer = window.setInterval(() => {
      const left = Math.round((endsAt - Date.now()) / SECOND);
      setSecondsLeft(left);
      if (left > 0) return;
      end();
      leave();
    }, SECOND);
    // The browser can bring this page back as it was left, with the timer still running.
    window.addEventListener('pagehide', end);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('pagehide', end);
      setSecondsLeft(undefined);
    };
  }, [isCounting, seconds]);

  return {
    countdown: isCounting ? text.returningIn(exit.host, secondsLeft ?? seconds) : undefined,
    stay: () => {
      setIsOver(true);
    },
  };
}
