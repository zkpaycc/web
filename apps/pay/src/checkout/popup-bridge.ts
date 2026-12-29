import { validateReturnUrl } from '@zkpay/i18n';
import type { Payment } from '@zkpay/sdk';

export type PopupEventType = 'ready' | 'seen' | 'paid' | 'done' | 'cancelled';

export interface PopupBridgeOptions {
  readonly mode: 'merchant' | 'popup' | undefined;
  readonly opener: string | undefined;
  readonly livemode: boolean;
  readonly paymentId: string;
}

export interface PopupBridge {
  readonly active: boolean;
  readonly targetOrigin: string | undefined;
  readonly host: string | undefined;
  readonly send: (type: PopupEventType, payment?: Payment | null) => void;
}

const INACTIVE_BRIDGE: PopupBridge = {
  active: false,
  targetOrigin: undefined,
  host: undefined,
  send: () => undefined,
};

export function createPopupBridge({
  mode,
  opener,
  livemode,
  paymentId,
}: PopupBridgeOptions): PopupBridge {
  if (mode !== 'popup' || opener === undefined || typeof window === 'undefined') {
    return INACTIVE_BRIDGE;
  }
  const openerWindow = window.opener as Window | null;
  if (openerWindow === null) return INACTIVE_BRIDGE;

  const validated = validateReturnUrl(opener, {
    allowLocalhost: import.meta.env.DEV || !livemode,
  });
  if (!validated.ok) return INACTIVE_BRIDGE;

  const parsed = new URL(validated.url);
  const targetOrigin = parsed.origin;
  const host = parsed.hostname;

  return {
    active: true,
    targetOrigin,
    host,
    send: (type, payment) => {
      try {
        openerWindow.postMessage(
          {
            type: `zkpay:checkout:${type}`,
            paymentId,
            status: payment?.status,
            amountStatus: payment?.amount_status,
            sequence: payment?.sequence,
          },
          targetOrigin,
        );
      } catch {
        return;
      }
    },
  };
}
