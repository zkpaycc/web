# Framework integrations

Copy-paste examples for common frontends and backends. Every snippet uses the same REST and webhook contract. Try a live sandbox at [zkpay.cc/demo](https://zkpay.cc/demo).

## Plain HTML

Load the self-contained browser bundle and use `<zkpay-pay-button>` or `<zkpay-channel>`:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>zkpay HTML Example</title>
    <script type="module" src="https://unpkg.com/@zkpay/checkout/dist/browser.js"></script>
  </head>
  <body>
    <zkpay-pay-button
      payment-id="zkpay1..."
      display-amount="25.00"
      asset="USDC"
    ></zkpay-pay-button>
  </body>
</html>
```

## React and Next.js

Create the payment on the server (never put your API key in client code) and launch checkout from a button handler:

```ts
import { openZkpayCheckout, watchZkpayPayment } from '@zkpay/checkout';
import { createZkpay, parseAssetAmount } from '@zkpay/sdk';

const zkpay = createZkpay({
  apiKey: process.env['ZKPAY_API_KEY'] ?? '',
  destinations: { evm: '0x1111111111111111111111111111111111111111' },
});

export async function createCheckoutSession(orderId: string) {
  const { payment, checkoutUrl } = await zkpay.createPayment({
    network: 'base-sepolia',
    asset: 'USDC',
    amount: parseAssetAmount('25.00', 'base-sepolia', 'USDC'),
    referenceId: orderId,
    returnOn: 'detected',
    autoRedirectSeconds: 5,
    redirectUrl: 'https://shop.example/thanks',
    cancelUrl: 'https://shop.example/cart',
  });
  return { paymentId: payment.id, checkoutUrl };
}

export function launchCheckout(paymentId: string, checkoutUrl: string): () => void {
  const stop = watchZkpayPayment({ paymentId });
  openZkpayCheckout({ checkoutUrl, onClose: stop });
  return stop;
}
```

## Vue 3

In Vue 3 (`<script setup lang="ts">`), call `registerZkpayElements()` once or import `openZkpayCheckout`:

```ts
import { openZkpayCheckout } from '@zkpay/checkout';
import { registerZkpayElements } from '@zkpay/checkout/elements';

registerZkpayElements();

export function openOrderCheckout(checkoutUrl: string): void {
  openZkpayCheckout({ checkoutUrl });
}
```

Configure Vite's Vue compiler option `isCustomElement: (tag) => tag.startsWith('zkpay-')` so Vue passes attributes cleanly to `<zkpay-channel>` and `<zkpay-pay-button>`.

## Node.js and Express

Always mount `express.raw({ type: 'application/json' })` on the webhook route before any JSON body parser:

```ts
import { WebhookVerificationError, createZkpay, isPaid, parseAssetAmount } from '@zkpay/sdk';
import express from 'express';

const zkpay = createZkpay({
  apiKey: process.env['ZKPAY_API_KEY'] ?? '',
  destinations: { evm: '0x1111111111111111111111111111111111111111' },
});
const knownOrders = new Set<string>();
const app = express();

app.post('/api/checkout', express.json(), async (req, res) => {
  const { payment, checkoutUrl } = await zkpay.createPayment({
    network: 'base-sepolia',
    asset: 'USDC',
    amount: parseAssetAmount('25.00', 'base-sepolia', 'USDC'),
    returnOn: 'detected',
    redirectUrl: 'https://shop.example/thanks',
  });
  knownOrders.add(payment.id);
  res.json({ paymentId: payment.id, checkoutUrl });
});

app.post('/api/channel', express.json(), async (req, res) => {
  const channel = await zkpay.getOrCreateChannel({
    network: 'base-sepolia',
    asset: 'USDC',
    referenceId: `customer:${String(req.body.customerId)}`,
  });
  knownOrders.add(channel.payment.id);
  res.json({ paymentId: channel.payment.id, depositAddress: channel.depositAddress });
});

app.post('/webhooks/zkpay', express.raw({ type: 'application/json' }), async (req, res) => {
  try {
    const { event } = await zkpay.verifyWebhook(req.body, req.headers, {
      isMyPayment: (id) => knownOrders.has(id),
      expectedMerchantId: process.env['ZKPAY_MERCHANT_ID'] ?? '',
    });
    const { payment } = event.data;
    if (event.type === 'payment.confirmed' && payment !== undefined && isPaid(payment)) {
      console.log('Fulfill order:', payment.id);
    }
    res.sendStatus(204);
  } catch (error) {
    if (error instanceof WebhookVerificationError) {
      res.sendStatus(400);
      return;
    }
    throw error;
  }
});
```

## Python and FastAPI

Create payments over REST and verify the raw body EIP-712 webhook signature with `eth-account`:

```python
import os
import time
import httpx
from eth_account import Account
from eth_account.messages import encode_typed_data
from eth_utils import keccak
from fastapi import FastAPI, HTTPException, Request

app = FastAPI()
PINNED_SIGNER = os.environ["ZKPAY_WEBHOOK_SIGNER"].lower()

@app.post("/checkout")
async def create_checkout():
    async with httpx.AsyncClient() as client:
        res = await client.post(
            "https://api.zkpay.cc/v2/payments",
            headers={"Authorization": f"Bearer {os.environ['ZKPAY_API_KEY']}"},
            json={
                "network": "base-sepolia",
                "asset": "USDC",
                "amount": "25000000",
                "return_on": "detected",
                "redirect_url": "https://shop.example/thanks",
            },
        )
    res.raise_for_status()
    return res.json()

@app.post("/webhooks/zkpay")
async def webhook(request: Request):
    raw_body = await request.body()
    event_id = request.headers.get("webhook-id", "")
    timestamp = int(request.headers.get("webhook-timestamp", "0"))
    signature_header = request.headers.get("webhook-signature", "")
    if abs(time.time() - timestamp) > 300:
        raise HTTPException(status_code=400, detail="stale_timestamp")
    typed_data = {
        "types": {
            "EIP712Domain": [
                {"name": "name", "type": "string"},
                {"name": "version", "type": "string"},
            ],
            "Webhook": [
                {"name": "id", "type": "string"},
                {"name": "timestamp", "type": "uint64"},
                {"name": "bodyHash", "type": "bytes32"},
            ],
        },
        "primaryType": "Webhook",
        "domain": {"name": "zkpay-webhook", "version": "1"},
        "message": {
            "id": event_id,
            "timestamp": timestamp,
            "bodyHash": keccak(raw_body),
        },
    }
    encoded = encode_typed_data(full_message=typed_data)
    for part in signature_header.split():
        pieces = part.split(",")
        if len(pieces) != 3 or pieces[0] != "eip712v1":
            continue
        recovered = Account.recover_message(encoded, signature=pieces[2]).lower()
        if recovered == PINNED_SIGNER:
            return {"ok": True}
    raise HTTPException(status_code=400, detail="invalid_signature")
```

## Go (`net/http`)

Use the standard library HTTP client to create payments and check `destination` in the response:

```go
package main

import (
	"bytes"
	"encoding/json"
	"net/http"
	"os"
)

func createPayment() (*http.Response, error) {
	body, err := json.Marshal(map[string]any{
		"network":               "base-sepolia",
		"asset":                 "USDC",
		"amount":                "25000000",
		"return_on":             "detected",
		"auto_redirect_seconds": 5,
		"redirect_url":          "https://shop.example/thanks",
	})
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequest("POST", "https://api.zkpay.cc/v2/payments", bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+os.Getenv("ZKPAY_API_KEY"))
	return http.DefaultClient.Do(req)
}
```

## PHP and Laravel

Call the REST API using cURL or Laravel's HTTP facade and verify webhook signatures against the raw body (`$request->getContent()`):

```php
<?php
$payload = json_encode([
    'network' => 'base-sepolia',
    'asset' => 'USDC',
    'amount' => '25000000',
    'return_on' => 'detected',
    'auto_redirect_seconds' => 5,
    'redirect_url' => 'https://shop.example/thanks',
], JSON_THROW_ON_ERROR);

$ch = curl_init('https://api.zkpay.cc/v2/payments');
curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_HTTPHEADER => [
        'Content-Type: application/json',
        'Authorization: Bearer ' . getenv('ZKPAY_API_KEY'),
    ],
    CURLOPT_POSTFIELDS => $payload,
]);
$response = curl_exec($ch);
```
