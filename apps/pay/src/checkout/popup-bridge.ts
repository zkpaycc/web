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
  readonly host: string | undefined;
  readonly send: (type: PopupEventType, payment?: Payment | null) => void;
}

const INACTIVE_BRIDGE: PopupBridge = {
  active: false,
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

  const { origin, hostname } = new URL(validated.url);

  return {
    active: true,
    host: hostname,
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
          origin,
        );
      } catch {
        return;
      }
    },
  };
}
