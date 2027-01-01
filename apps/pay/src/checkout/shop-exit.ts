import type { Payment } from '@zkpay/sdk';
import type { PaymentProgress } from '../payment-progress.ts';
import { checkShopUrl, type PopupBridge, type PopupEventType } from './popup-bridge.ts';

/** `short`: something arrived, but the payment still needs the payer or the seller. */
type MoneyStage = 'none' | 'short' | 'on_its_way' | 'done';

export interface ShopExit {
  readonly host: string;
  readonly isDone: boolean;
  /** Missing in a popup, which closes instead. */
  readonly url?: string;
  readonly leave: () => void;
}

interface MoneyFacts {
  readonly isChannel: boolean;
  readonly isDone: boolean;
  readonly isSending: boolean;
  readonly progress: PaymentProgress;
}

interface ExitFacts extends MoneyFacts {
  readonly live: Payment | null;
  readonly popupBridge: PopupBridge | undefined;
}

function moneyStageOf({ isChannel, isDone, isSending, progress }: MoneyFacts): MoneyStage {
  const { status, received, missing } = progress;
  if (isDone) return 'done';
  if (isSending) return 'on_its_way';
  if (isChannel) return 'none';
  if (received > 0n && missing === 0n) return 'on_its_way';
  return status === 'waiting' ? 'none' : 'short';
}

const LAST_WORDS: Partial<Record<MoneyStage, PopupEventType>> = { none: 'cancelled', done: 'done' };

function shopLink({ redirect_url: afterPaying, cancel_url: cart }: Payment, stage: MoneyStage, isChannel: boolean) {
  if (isChannel) return stage === 'done' ? (afterPaying ?? cart) : (cart ?? afterPaying);
  if (stage === 'done') return afterPaying;
  return stage === 'on_its_way' ? null : cart;
}

export function shopExitOf({ live, popupBridge, ...money }: ExitFacts): ShopExit | undefined {
  const { isChannel, isDone } = money;
  const stage = moneyStageOf(money);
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
