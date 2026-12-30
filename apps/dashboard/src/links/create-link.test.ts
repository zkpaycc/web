// @vitest-environment jsdom
import { NETWORKS } from '@zkpay/registry';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { closeBrowser, signedInOwner } from '../../test/open-app.tsx';
import { MY_ADDRESSES, REGISTRY } from '../../test/payments.ts';
import { ApiClient } from '../api/client.ts';
import { API_URL } from '../../test/fake-api.ts';
import { mintPayment, saveLink } from './create-link.ts';

describe('saveLink', () => {
  afterEach(closeBrowser);

  it('omits destination when reusing a payment channel on an authenticated account', async () => {
    const { api, merchant, owner } = await signedInOwner();
    vi.stubGlobal('fetch', api.fetch);
    const token = api.signIn({ family: 'eip155', address: owner.address });
    const client = new ApiClient({ baseUrl: API_URL, token });
    const asset = REGISTRY.assets.find(
      (one) => one.network === NETWORKS.BASE_SEPOLIA && one.symbol === 'USDC',
    );
    if (asset === undefined) throw new Error('expected Base Sepolia USDC');
    const request = {
      kind: 'per_customer' as const,
      network: NETWORKS.BASE_SEPOLIA,
      asset: asset.id,
      amount: undefined,
      destination: MY_ADDRESSES.eip155,
      referenceId: 'customer:alice',
    };
    const minted = await mintPayment(request, REGISTRY);

    await saveLink({ client, destinations: merchant.destinations, registry: REGISTRY }, request, minted);

    const [call] = api.callsTo('POST', '/v2/payments');
    expect(call?.body).toMatchObject({
      network: NETWORKS.BASE_SEPOLIA,
      asset: asset.id,
      kind: 'per_customer',
      reuse_channel: true,
      reference_id: 'customer:alice',
    });
    expect(call?.body).not.toHaveProperty('destination');
  });
});
