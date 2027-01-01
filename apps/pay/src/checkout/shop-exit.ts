import type { Payment } from '@zkpay/sdk';
import type { MoneyStage } from './money-stage.ts';
import { checkShopUrl, type PopupBridge, type PopupEventType } from './popup-bridge.ts';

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
        if (lastWord !== undefined && live !== null) popupBridge.send(lastWord, live);
        window.close();
      },
    };
  }
  if (live === null) return undefined;
  const link = shopLink(live, stage, isChannel);
  if (link === null) return undefined;
  const checked = checkShopUrl(link, live.livemode);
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
