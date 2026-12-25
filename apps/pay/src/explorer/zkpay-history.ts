import type { Payment } from '@zkpay/sdk';
import { readSetting, saveSetting } from '@zkpay/ui/lib/display-settings';
import { useEffect, useState } from 'react';
import { usePayEnvironment } from '../environment.ts';
import { readPayment } from '../zkpay-api.ts';

const HISTORY_KEY = 'zkpay.explorer.history';

export interface FasterHistory {
  readonly isAvailable: boolean;
  readonly isOn: boolean;
  readonly turn: (isOn: boolean) => void;
}

export function useFasterHistory(): FasterHistory {
  const { apiBaseUrl } = usePayEnvironment();
  const [isChosen, setIsChosen] = useState(() => readSetting(HISTORY_KEY) === 'on');
  const isAvailable = apiBaseUrl !== null;
  return {
    isAvailable,
    isOn: isAvailable && isChosen,
    turn: (isOn) => {
      saveSetting(HISTORY_KEY, isOn ? 'on' : null);
      setIsChosen(isOn);
    },
  };
}

export type ZkpayHistory =
  | { readonly kind: 'loading' | 'not_registered' | 'failed' }
  | { readonly kind: 'payment'; readonly payment: Payment };

export function useZkpayHistory(id: string, isOn: boolean): ZkpayHistory | undefined {
  const { apiBaseUrl, fetchFn } = usePayEnvironment();
  const [history, setHistory] = useState<ZkpayHistory>();

  useEffect(() => {
    if (!isOn || apiBaseUrl === null) {
      setHistory(undefined);
      return undefined;
    }
    let isWanted = true;
    setHistory({ kind: 'loading' });
    void readPayment(apiBaseUrl, id, { fetchFn }).then((answer) => {
      if (isWanted) setHistory(answer.kind === 'unchanged' ? { kind: 'failed' } : answer);
    });
    return () => {
      isWanted = false;
    };
  }, [id, isOn, apiBaseUrl, fetchFn]);

  return history;
}
