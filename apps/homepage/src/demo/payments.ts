import { TransportError, createZkpay, parseAssetAmount, type CreatePaymentParams } from '@zkpay/sdk';
import { COIN, type DemoNetwork, type Endpoints } from './settings.ts';

export interface Receiver {
  readonly network: DemoNetwork;
  readonly address: string;
}

interface Checkout {
  /** A decimal number of coins, like `12.00`. */
  readonly amount: string;
  readonly returnUrl: string;
  readonly cancelUrl: string;
  readonly returnsWhenSeen: boolean;
}

async function create(
  { network, address }: Receiver,
  { apiUrl, payOrigin }: Endpoints,
  params: Partial<CreatePaymentParams>,
): Promise<string> {
  const zkpay = createZkpay({
    destinations: { [network.destinationKey]: address },
    baseUrl: apiUrl,
    checkoutOrigin: payOrigin,
  });
  try {
    const { payment } = await zkpay.createPayment({ network: network.caip2, asset: COIN, ...params });
    return payment.id;
  } catch (error) {
    if (!(error instanceof TransportError)) throw error;
    throw new Error('zkpay cannot be reached right now. Try again in a minute.', { cause: error });
  }
}

export function createOneTimePayment(
  receiver: Receiver,
  endpoints: Endpoints,
  { amount, returnUrl, cancelUrl, returnsWhenSeen }: Checkout,
): Promise<string> {
  return create(receiver, endpoints, {
    amount: parseAssetAmount(amount, receiver.network.caip2, COIN),
    returnOn: returnsWhenSeen ? 'detected' : 'confirmed',
    autoRedirectSeconds: 5,
    redirectUrl: returnUrl,
    cancelUrl,
  });
}

export function createChannel(receiver: Receiver, endpoints: Endpoints): Promise<string> {
  return create(receiver, endpoints, {});
}
