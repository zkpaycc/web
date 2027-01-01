import { validateReturnUrl } from '@zkpay/i18n';
import type { Payment } from '@zkpay/sdk';

export type PopupEventType = 'ready' | 'status' | 'seen' | 'paid' | 'done' | 'cancelled';

export interface PopupBridgeOptions {
  readonly mode: 'merchant' | 'popup' | undefined;
  readonly opener: string | undefined;
  readonly livemode: boolean;
  readonly paymentId: string;
}

export interface PopupBridge {
  readonly host: string;
  readonly send: (type: PopupEventType, payment?: Payment | null) => void;
}

export function createPopupBridge({
  mode,
  opener,
  livemode,
  paymentId,
}: PopupBridgeOptions): PopupBridge | undefined {
  if (mode !== 'popup' || opener === undefined || typeof window === 'undefined') return undefined;
  const openerWindow = window.opener as Window | null;
  if (openerWindow === null) return undefined;

  const validated = validateReturnUrl(opener, {
    allowLocalhost: import.meta.env.DEV || !livemode,
  });
  if (!validated.ok) return undefined;

  const { origin, hostname } = new URL(validated.url);

  return {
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
