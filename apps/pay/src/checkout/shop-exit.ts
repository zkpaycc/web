import { validateReturnUrl } from '@zkpay/i18n';
import type { Payment } from '@zkpay/sdk';
import type { PopupBridge, PopupEventType } from './popup-bridge.ts';

/** `short`: something arrived, but the payment still needs the payer or the seller. */
export type MoneyStage = 'none' | 'short' | 'on_its_way' | 'done';

export interface ShopExit {
  readonly host: string;
  readonly isDone: boolean;
  /** Missing in a popup, which closes instead. */
  readonly url?: string;
  readonly leave: () => void;
}

interface ExitFacts {
  readonly stage: MoneyStage;
  readonly isChannel: boolean;
  readonly live: Payment | null;
  readonly popupBridge: PopupBridge | undefined;
}

interface StageFacts {
  readonly isDone: boolean;
  readonly isSending: boolean;
  readonly isInFull: boolean;
  readonly isUntouched: boolean;
}

export function moneyStageOf({ isDone, isSending, isInFull, isUntouched }: StageFacts): MoneyStage {
  if (isDone) return 'done';
  if (isSending || isInFull) return 'on_its_way';
  return isUntouched ? 'none' : 'short';
}

const LAST_WORDS: Partial<Record<MoneyStage, PopupEventType>> = { none: 'cancelled', done: 'done' };

function shopLink({ redirect_url: afterPaying, cancel_url: cart }: Payment, stage: MoneyStage, isChannel: boolean) {
  if (isChannel) return stage === 'done' ? (afterPaying ?? cart) : (cart ?? afterPaying);
  if (stage === 'done') return afterPaying;
  return stage === 'on_its_way' ? null : cart;
}

export function shopExitOf({ stage, isChannel, live, popupBridge }: ExitFacts): ShopExit | undefined {
  const isDone = stage === 'done';
  if (popupBridge !== undefined) {
    return {
      host: popupBridge.host,
      isDone,
      leave: () => {
        const lastWord = LAST_WORDS[stage];
        if (lastWord !== undefined) popupBridge.send(lastWord, live);
        window.close();
      },
    };
  }
  if (live === null) return undefined;
  const link = shopLink(live, stage, isChannel);
  if (link === null) return undefined;
  const checked = validateReturnUrl(link, { allowLocalhost: import.meta.env.DEV || !live.livemode });
  if (!checked.ok) return undefined;
  const { url, domain } = checked;
  return {
    host: domain.hostname,
    isDone,
    url,
    leave: () => {
      window.location.assign(url);
    },
  };
}
