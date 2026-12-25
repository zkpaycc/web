// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { API_URL, FakeApi } from '../../test/fake-api.ts';
import { CUSTOMER, MY_ADDRESSES, paymentWith, REGISTRY } from '../../test/payments.ts';
import { ApiClient } from '../api/client.ts';
import type { Payment } from '../api/types.ts';
import type { Wallet } from '../wallets.ts';
import type { Refund } from './refund-record.ts';
import { sendRefund } from './send-refund.ts';

const HASH = `0x${'22'.repeat(32)}`;

describe('sendRefund', () => {
  const send = vi.fn(() => Promise.resolve(HASH));
  const wallet: Wallet = {
    family: 'eip155',
    key: 'cc.zkpay.test',
    name: 'Test Wallet',
    connect: () => Promise.reject(new Error('Not needed')),
    prepareTransfer: () => Promise.resolve(send),
  };
  let client: ApiClient;
  let payment: Payment;
  let refund: Refund;

  beforeEach(async () => {
    const api = new FakeApi('https://app.example.com');
    const owner = { family: 'eip155', address: MY_ADDRESSES.eip155 };
    payment = await paymentWith({ amount: '25000000' });
    api.addMerchant({ owner, payments: [payment] });
    vi.stubGlobal('fetch', api.fetch);
    client = new ApiClient({ baseUrl: API_URL, token: api.signIn(owner) });
    refund = { network: payment.network, asset: payment.asset, amount: '10000000', to: CUSTOMER };
  });

  afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('sends one refund when it is started twice at the same time', async () => {
    const start = (): Promise<Payment> =>
      sendRefund({ client, registry: REGISTRY, wallet }, payment.id, refund);

    const results = await Promise.allSettled([start(), start()]);

    expect(send).toHaveBeenCalledTimes(1);
    expect(results.map(({ status }) => status).toSorted()).toEqual(['fulfilled', 'rejected']);
  });

  it('sends nothing with a wallet that this page can not send with', async () => {
    const { family, key, name, connect } = wallet;

    await expect(
      sendRefund(
        { client, registry: REGISTRY, wallet: { family, key, name, connect } },
        payment.id,
        refund,
      ),
    ).rejects.toThrow("Test Wallet can't send a refund from this page.");
    expect(send).not.toHaveBeenCalled();
  });
});
