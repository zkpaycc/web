# Start from your framework

Create a payment in the language and framework that you use, and send your customer to the checkout. Every example does the same two things: it creates the payment on your server, and it saves the payment id with the order.

Receiving the result works the same everywhere. [Receive webhooks](/webhooks#verify-an-event) has the code for TypeScript, Python, Go and PHP.

## Next.js

A route handler creates the payment. The same function works wherever a route gets a standard `Request`, such as in Bun and Cloudflare Workers. Other frameworks wrap the request, so pass it on: `(c) => POST(c.req.raw)` in Hono, or `({ request }) => POST(request)` in SvelteKit and Remix:

```ts
import { createZkpay, parseAssetAmount } from '@zkpay/sdk';

const zkpay = createZkpay({
  apiKey: process.env['ZKPAY_API_KEY'] ?? '',
  destinations: { evm: '0x1111111111111111111111111111111111111111' },
});

interface Orders {
  priceOf(orderId: string): Promise<string>;
  savePayment(orderId: string, paymentId: string): Promise<void>;
}
declare const orders: Orders;

export async function POST(request: Request): Promise<Response> {
  const form = await request.formData();
  const orderId = String(form.get('orderId'));
  const { payment, checkoutUrl } = await zkpay.createPayment({
    network: 'base-sepolia',
    asset: 'USDC',
    amount: parseAssetAmount(await orders.priceOf(orderId), 'base-sepolia', 'USDC'),
    referenceId: orderId,
    redirectUrl: 'https://shop.example/thanks',
    cancelUrl: 'https://shop.example/cart',
  });
  await orders.savePayment(orderId, payment.id);
  return Response.redirect(checkoutUrl, 303);
}
```

A plain form is enough on the page. It works before any script has loaded:

```html
<form method="post" action="/checkout">
  <input type="hidden" name="orderId" value="ORD-4411" />
  <button>Pay with crypto</button>
</form>
```

> [!WARNING]
> Look up the price on your server. If the browser sends the amount, your customer can change it.

## Express

```ts
import { createZkpay, parseAssetAmount } from '@zkpay/sdk';
import express from 'express';

const zkpay = createZkpay({
  apiKey: process.env['ZKPAY_API_KEY'] ?? '',
  destinations: { evm: '0x1111111111111111111111111111111111111111' },
});
const prices = new Map([['ORD-4411', '25.00']]);
const paymentIds = new Map<string, string>();
const app = express();

app.post('/checkout/:orderId', async (req, res) => {
  const { orderId } = req.params;
  const price = prices.get(orderId);
  if (price === undefined) {
    res.sendStatus(404);
    return;
  }
  const { payment, checkoutUrl } = await zkpay.createPayment({
    network: 'base-sepolia',
    asset: 'USDC',
    amount: parseAssetAmount(price, 'base-sepolia', 'USDC'),
    referenceId: orderId,
  });
  paymentIds.set(payment.id, orderId);
  res.redirect(303, checkoutUrl);
});
```

For webhooks, mount `express.raw({ type: 'application/json' })` on the webhook route, before `express.json()`. The signature covers the raw body:

```ts
import { WebhookVerificationError, createZkpay, isPaid } from '@zkpay/sdk';
import express from 'express';

const zkpay = createZkpay({
  destinations: { evm: '0x1111111111111111111111111111111111111111' },
});
const orders = new Map<string, 'open' | 'fulfilled'>();
const app = express();

app.post('/webhooks/zkpay', express.raw({ type: 'application/json' }), async (req, res) => {
  try {
    const { event } = await zkpay.verifyWebhook(req.body, req.headers, {
      isMyPayment: (id) => orders.has(id),
      expectedMerchantId: process.env['ZKPAY_MERCHANT_ID'] ?? '',
    });
    const { payment } = event.data;
    if (event.type === 'payment.confirmed' && payment !== undefined && isPaid(payment)) {
      orders.set(payment.id, 'fulfilled');
    }
    res.sendStatus(204);
  } catch (error) {
    if (!(error instanceof WebhookVerificationError)) throw error;
    res.sendStatus(400);
  }
});
```

## React, Vue and other browser frameworks

The browser never creates a payment, because that needs your prices and your API key. It asks your server for the `checkoutUrl` and opens it. The routes above redirect, which is right for a form. For a script, respond with JSON instead, in Express with `res.json({ checkoutUrl })`:

```ts
import { openZkpayCheckout } from '@zkpay/checkout';

export async function pay(orderId: string): Promise<void> {
  const response = await fetch(`/checkout/${orderId}`, { method: 'POST' });
  const { checkoutUrl } = (await response.json()) as { checkoutUrl: string };
  openZkpayCheckout({ checkoutUrl });
}
```

The elements `<zkpay-pay-button>` and `<zkpay-channel>` work in every framework after one call of `registerZkpayElements` from `@zkpay/checkout/elements`. In Vue, set the compiler option `isCustomElement: (tag) => tag.startsWith('zkpay-')`.

## Python

This example uses FastAPI and `httpx`. Amounts are whole numbers in the [smallest unit](/amounts#networks-and-coins), so multiply without floating point numbers:

```python
import os
from decimal import Decimal

import httpx
from fastapi import FastAPI, HTTPException
from fastapi.responses import RedirectResponse

app = FastAPI()
PRICES = {"ORD-4411": Decimal("25.00")}
USDC_ON_BASE = 10**6
payment_ids: dict[str, str] = {}


@app.post("/checkout/{order_id}")
async def checkout(order_id: str):
    if order_id not in PRICES:
        raise HTTPException(status_code=404)
    async with httpx.AsyncClient() as client:
        response = await client.post(
            "https://api.zkpay.cc/v2/payments",
            headers={
                "Authorization": f"Bearer {os.environ['ZKPAY_API_KEY']}",
                "Idempotency-Key": order_id,
            },
            json={
                "network": "base-sepolia",
                "asset": "USDC",
                "amount": str(int(PRICES[order_id] * USDC_ON_BASE)),
                "reference_id": order_id,
                "redirect_url": "https://shop.example/thanks",
            },
        )
    response.raise_for_status()
    payment = response.json()
    payment_ids[payment["id"]] = order_id
    return RedirectResponse(payment["checkout_url"], status_code=303)
```

## Go

This function needs only the standard library:

```go
package checkout

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
)

type Payment struct {
	ID          string `json:"id"`
	CheckoutURL string `json:"checkout_url"`
}

func CreatePayment(orderID, amount string) (Payment, error) {
	body, err := json.Marshal(map[string]any{
		"network":      "base-sepolia",
		"asset":        "USDC",
		"amount":       amount,
		"reference_id": orderID,
		"redirect_url": "https://shop.example/thanks",
	})
	if err != nil {
		return Payment{}, err
	}
	request, err := http.NewRequest(http.MethodPost, "https://api.zkpay.cc/v2/payments", bytes.NewReader(body))
	if err != nil {
		return Payment{}, err
	}
	request.Header.Set("Content-Type", "application/json")
	request.Header.Set("Authorization", "Bearer "+os.Getenv("ZKPAY_API_KEY"))
	request.Header.Set("Idempotency-Key", orderID)

	response, err := http.DefaultClient.Do(request)
	if err != nil {
		return Payment{}, err
	}
	defer response.Body.Close()
	if response.StatusCode >= 300 {
		return Payment{}, fmt.Errorf("zkpay responded with %s", response.Status)
	}
	var payment Payment
	return payment, json.NewDecoder(response.Body).Decode(&payment)
}
```

Save `payment.ID` with the order, and then redirect to `payment.CheckoutURL`.

## PHP

This function needs the `curl` extension. In Laravel, the `Http` facade does the same in fewer lines:

```php
<?php

function createPayment(string $orderId, string $amount): array
{
    $curl = curl_init('https://api.zkpay.cc/v2/payments');
    curl_setopt_array($curl, [
        CURLOPT_POST => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER => [
            'Content-Type: application/json',
            'Authorization: Bearer ' . getenv('ZKPAY_API_KEY'),
            'Idempotency-Key: ' . $orderId,
        ],
        CURLOPT_POSTFIELDS => json_encode([
            'network' => 'base-sepolia',
            'asset' => 'USDC',
            'amount' => $amount,
            'reference_id' => $orderId,
            'redirect_url' => 'https://shop.example/thanks',
        ], JSON_THROW_ON_ERROR),
    ]);
    $body = curl_exec($curl);
    $status = curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
    if ($body === false || $status >= 300) {
        throw new RuntimeException("zkpay responded with $status");
    }
    return json_decode($body, true, flags: JSON_THROW_ON_ERROR);
}
```

Save `$payment['id']` with the order, and then redirect to `$payment['checkout_url']`.

## Without a server

Create the payment in the [dashboard](https://app.zkpay.cc/payments/new) and send your customer the checkout link, for example by chat or email. The dashboard shows when it is paid.
