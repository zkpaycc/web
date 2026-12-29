// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { shortenAddress } from '../components/TransactionLink.tsx';
import { createPopupBridge } from './popup-bridge.ts';

describe('shortenAddress', () => {
  it('keeps the start and the end of an address, with three dots between them', () => {
    const evm = shortenAddress('0x70997970C51812dc3A010C7d01b50e0d17dc79C8');
    expect(evm).toBe('0x7099...79C8');
    expect(evm.split('...')).toHaveLength(2);

    const sol = shortenAddress('7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU');
    expect(sol).toBe('7xKXt...sgAsU');
    expect(sol.split('...')).toHaveLength(2);
  });
});

describe('createPopupBridge', () => {
  const originalOpener: unknown = window.opener;

  afterEach(() => {
    Object.defineProperty(window, 'opener', { value: originalOpener, configurable: true });
    vi.restoreAllMocks();
  });

  it('posts only to the origin that opened it, and never to an unsafe one', () => {
    const postMessage = vi.fn();
    Object.defineProperty(window, 'opener', { value: { postMessage }, configurable: true });

    const valid = createPopupBridge({
      mode: 'popup',
      opener: 'https://shop.example/checkout',
      livemode: true,
      paymentId: 'zkpay1abc',
    });
    expect(valid.active).toBe(true);
    expect(valid.targetOrigin).toBe('https://shop.example');
    valid.send('seen', null);
    expect(postMessage).toHaveBeenCalledWith(
      {
        type: 'zkpay:checkout:seen',
        paymentId: 'zkpay1abc',
        status: undefined,
        amountStatus: undefined,
        sequence: undefined,
      },
      'https://shop.example',
    );
    valid.send('done', null);
    expect(postMessage).toHaveBeenCalledWith(
      {
        type: 'zkpay:checkout:done',
        paymentId: 'zkpay1abc',
        status: undefined,
        amountStatus: undefined,
        sequence: undefined,
      },
      'https://shop.example',
    );

    const blocked = createPopupBridge({
      mode: 'popup',
      opener: 'javascript:alert(1)',
      livemode: true,
      paymentId: 'zkpay1abc',
    });
    expect(blocked.active).toBe(false);
    blocked.send('paid', null);
    expect(postMessage).toHaveBeenCalledTimes(2);

    const localhostOnMainnet = createPopupBridge({
      mode: 'popup',
      opener: 'http://localhost:3000',
      livemode: true,
      paymentId: 'zkpay1abc',
    });
    expect(localhostOnMainnet.active).toBe(import.meta.env.DEV);
  });
});
