import { createZkpay, isPaid, WebhookVerificationError } from '@zkpay/sdk';
import { orders } from './orders.ts';

const zkpay = createZkpay({
  destinations: { evm: '0x1111111111111111111111111111111111111111' },
});

export async function checkout(orderId: string): Promise<Response> {
  const { payment, checkoutUrl } = await zkpay.createPayment({
    network: 'base-sepolia',
    asset: 'USDC',
    amount: '10000000',
    webhookUrl: 'https://shop.example/webhooks/zkpay',
  });
  await orders.savePayment(orderId, payment.id);
  return Response.redirect(checkoutUrl);
}

export async function webhook(request: Request): Promise<Response> {
  try {
    const body = await request.text();
    const { event } = await zkpay.verifyWebhook(body, request.headers, {
      isMyPayment: (id) => orders.hasPayment(id),
    });
    const { payment } = event.data;
    if (event.type === 'payment.confirmed' && payment && isPaid(payment)) {
      await orders.shipOnce(payment.id);
    }
    return new Response(null, { status: 204 });
  } catch (error) {
    if (!(error instanceof WebhookVerificationError)) throw error;
    return new Response(null, { status: 400 });
  }
}
