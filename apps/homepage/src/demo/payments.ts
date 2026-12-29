import { mintId } from '@zkpay/sdk/mint';
import { parseAssetAmount, type RegisterPaymentRequest } from '@zkpay/sdk';
import { COIN } from './settings.ts';

interface NewPayment {
  readonly network: string;
  readonly destination: string;
  readonly reference: string;
}

async function register(apiUrl: string, body: RegisterPaymentRequest): Promise<void> {
  const response = await fetch(`${apiUrl}/v2/payments`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }).catch(() => {
    throw new Error('zkpay cannot be reached right now. Try again in a minute.');
  });
  if (response.ok) return;
  const answer = (await response.json().catch(() => ({}))) as { readonly error?: { readonly message?: string } };
  throw new Error(answer.error?.message ?? `zkpay answered with status ${String(response.status)}. Try again in a minute.`);
}

interface Checkout {
  /** A decimal number of coins, like `25.00`. */
  readonly amount: string;
  readonly returnUrl: string;
  readonly cancelUrl: string;
  readonly returnsWhenSeen: boolean;
}

export async function createOneTimePayment(
  apiUrl: string,
  { network, destination, reference }: NewPayment,
  { amount, returnUrl, cancelUrl, returnsWhenSeen }: Checkout,
): Promise<string> {
  const { id, deposit } = await mintId(
    { network, asset: COIN, amount: parseAssetAmount(amount, network, COIN) },
    { destination },
  );
  await register(apiUrl, {
    id,
    deposit_address: deposit.address,
    kind: 'single',
    reference_id: reference,
    return_on: returnsWhenSeen ? 'detected' : 'confirmed',
    auto_redirect_seconds: 5,
    redirect_url: returnUrl,
    cancel_url: cancelUrl,
  });
  return id;
}

export async function createChannel(
  apiUrl: string,
  { network, destination, reference }: NewPayment,
): Promise<string> {
  const { id, deposit } = await mintId({ network, asset: COIN }, { destination });
  await register(apiUrl, { id, deposit_address: deposit.address, kind: 'per_customer', reference_id: reference });
  return id;
}
