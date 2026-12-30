# Receive webhooks

zkpay posts a signed event to your server when something happens to a payment. Verify the signature, check that the payment is yours, and fulfil the order once.

## Add an endpoint

With an account, add the address of your server in the [dashboard](https://app.zkpay.cc/webhooks) under Webhooks. zkpay sends a signed `webhook.ping` first and adds the endpoint when your server responds with a 2xx within 5 seconds. You can add up to 20 endpoints. Each one gets every event, unless you limit its `types` through the [API](/api#post-v2-webhook-endpoints).

You can also pass `webhook_url`, or `webhookUrl` in the SDK, on `createPayment` or `getOrCreateChannel`, with or without an API key. With an account, it replaces your dashboard webhook endpoints for that payment or channel only. Account events such as `destination.changed` and `webhook.ping` still go only to your dashboard endpoints. Without an account, that address gets the events of that payment. zkpay sends it an unsigned test request first, and refuses the payment with `endpoint_unreachable` if your server does not respond within 5 seconds with a 2xx, 400, 401 or 403. So put the route online before you create the first payment.

The address has to be public and use `https`. For your own machine, use a [tunnel](/testing#test-your-webhook-endpoint).

## Verify an event

Read the raw body before anything parses it, because the signature covers the exact bytes. The SDK checks the signature, the time, that the payment is one you saved, and that the body matches its payment id. Pass `expected.destination` too if you want to check that a payment goes to a specific wallet:

```ts
import { WebhookVerificationError, createZkpay, isPaid } from '@zkpay/sdk';

interface Orders {
  has(paymentId: string): Promise<boolean>;
  fulfilOnce(paymentId: string): Promise<void>;
}

const zkpay = createZkpay();

export async function handleWebhook(request: Request, orders: Orders): Promise<Response> {
  try {
    const { event } = await zkpay.verifyWebhook(await request.text(), request.headers, {
      isMyPayment: (id) => orders.has(id),
      expectedMerchantId: process.env.ZKPAY_MERCHANT_ID!,
    });
    const { payment } = event.data;
    if (event.type === 'payment.confirmed' && payment !== undefined && isPaid(payment)) {
      await orders.fulfilOnce(payment.id);
    }
    return new Response(null, { status: 204 });
  } catch (error) {
    if (error instanceof WebhookVerificationError) return new Response(null, { status: 400 });
    throw error;
  }
}
```

```python
import os
import time

from eth_account import Account
from eth_account.messages import encode_typed_data
from eth_utils import keccak

SIGNER = os.environ["ZKPAY_WEBHOOK_SIGNER"].lower()
DOMAIN = {"name": "zkpay-webhook", "version": "1"}
WEBHOOK_TYPE = {
    "Webhook": [
        {"name": "id", "type": "string"},
        {"name": "timestamp", "type": "uint64"},
        {"name": "bodyHash", "type": "bytes32"},
    ]
}


def is_from_zkpay(body: bytes, headers) -> bool:
    timestamp = headers.get("webhook-timestamp", "")
    if not timestamp.isdecimal() or abs(time.time() - int(timestamp)) > 300:
        return False
    message = encode_typed_data(
        DOMAIN,
        WEBHOOK_TYPE,
        {
            "id": headers.get("webhook-id", ""),
            "timestamp": int(timestamp),
            "bodyHash": keccak(body),
        },
    )
    for entry in headers.get("webhook-signature", "").split():
        scheme, _, signature = entry.partition(",")
        signature = signature.rpartition(",")[2]
        if scheme != "eip712v1":
            continue
        try:
            if Account.recover_message(message, signature=signature).lower() == SIGNER:
                return True
        except Exception:
            continue
    return False
```

```go
package webhook

import (
	"math/big"
	"net/http"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/crypto"
)

var (
	signer      = common.HexToAddress(os.Getenv("ZKPAY_WEBHOOK_SIGNER"))
	domain      = common.FromHex("0xbf227c9881f9d52bc197962a733e1795629da224771d47d03ff76c1dda29bd98")
	webhookType = common.FromHex("0xf1fdc98c6f62a8b986f32c48eb79d1f46456119dbb3c094d15b1114996334d36")
)

func IsFromZkpay(body []byte, header http.Header) bool {
	seconds, err := strconv.ParseInt(header.Get("webhook-timestamp"), 10, 64)
	if err != nil || time.Since(time.Unix(seconds, 0)).Abs() > 5*time.Minute {
		return false
	}
	content := crypto.Keccak256(
		webhookType,
		crypto.Keccak256([]byte(header.Get("webhook-id"))),
		common.LeftPadBytes(big.NewInt(seconds).Bytes(), 32),
		crypto.Keccak256(body),
	)
	digest := crypto.Keccak256([]byte{0x19, 0x01}, domain, content)

	for _, entry := range strings.Fields(header.Get("webhook-signature")) {
		parts := strings.Split(entry, ",")
		if len(parts) != 3 || parts[0] != "eip712v1" {
			continue
		}
		signature := common.FromHex(parts[2])
		if len(signature) != 65 {
			continue
		}
		signature[64] -= 27
		key, err := crypto.SigToPub(digest, signature)
		if err == nil && crypto.PubkeyToAddress(*key) == signer {
			return true
		}
	}
	return false
}
```

```php
<?php

use Elliptic\EC;
use kornrunner\Keccak;

const ZKPAY_DOMAIN = 'bf227c9881f9d52bc197962a733e1795629da224771d47d03ff76c1dda29bd98';
const ZKPAY_WEBHOOK_TYPE = 'f1fdc98c6f62a8b986f32c48eb79d1f46456119dbb3c094d15b1114996334d36';

function isFromZkpay(string $body, string $id, string $timestamp, string $signatures): bool
{
    if (!ctype_digit($timestamp) || abs(time() - (int) $timestamp) > 300) {
        return false;
    }
    $content = Keccak::hash(hex2bin(
        ZKPAY_WEBHOOK_TYPE
        . Keccak::hash($id, 256)
        . str_pad(dechex((int) $timestamp), 64, '0', STR_PAD_LEFT)
        . Keccak::hash($body, 256)
    ), 256);
    $digest = Keccak::hash(hex2bin('1901' . ZKPAY_DOMAIN . $content), 256);

    foreach (preg_split('/\s+/', trim($signatures)) as $entry) {
        if (!preg_match('/^eip712v1,[^,]+,0x([0-9a-f]{64})([0-9a-f]{64})(1b|1c)$/i', $entry, $match)) {
            continue;
        }
        try {
            $key = (new EC('secp256k1'))->recoverPubKey(
                $digest,
                ['r' => $match[1], 's' => $match[2]],
                hexdec($match[3]) - 27
            );
        } catch (Exception) {
            continue;
        }
        $address = '0x' . substr(Keccak::hash(hex2bin(substr($key->encode('hex'), 2)), 256), 24);
        if (hash_equals(strtolower(getenv('ZKPAY_WEBHOOK_SIGNER')), $address)) {
            return true;
        }
    }
    return false;
}
```

`ZKPAY_MERCHANT_ID` is your account id. Copy it from Webhooks in the dashboard before you add the endpoint, because `webhook.ping` needs it.

The handler fulfils test payments too. Before you go live, add `payment.livemode` to the condition.

The other examples need these packages: `eth-account` for Python, `github.com/ethereum/go-ethereum` for Go, and `kornrunner/keccak` with `simplito/elliptic-php` and the `gmp` extension for PHP. They say whether an event is from zkpay. After that, parse the body and read `data.payment`.

Without the SDK, set `ZKPAY_WEBHOOK_SIGNER` to the address in `webhookSigners` of [`/v2/registry`](https://api.zkpay.cc/v2/registry). Keep it in your configuration instead of reading it for each event, so that nobody can swap it.

> [!WARNING]
> A valid signature is not enough. Anyone can create a payment to your wallet, and zkpay signs the events for that one too. Always look up `data.payment.id` among the payments that you saved. In the SDK that is `isMyPayment`, and it has to return exactly `true`.

If you also create payments in the dashboard, save their ids too. The handler refuses the ones that it does not know with a 400, and zkpay counts that as a failed attempt.

## Handle it once

The same event can arrive more than once, and events can arrive in another order than they happened.

- Store the `webhook-id` header, or `webhookId` in the SDK, and skip an event that you have handled. It stays the same when an event is sent again.
- Each payment has a `sequence` that grows with every change. Of two copies, the one with the higher number is newer.
- Respond within 5 seconds with any 2xx status. Put slow work in a queue.
- Respond with a 2xx to event types that you do not know. New ones can be added at any time.

## What an event contains

The body has the payment as it was at that moment, and the transfer or the forwarding transaction that caused the event:

```json
{
  "object": "event",
  "id": "evt_01KDSYWEJRNZNVM0JSY01JJQXD",
  "type": "payment.confirmed",
  "version": 2,
  "created_at": "2025-12-31T10:22:31Z",
  "data": {
    "payment": {
      "id": "zkpay1qgqszq3pq522rgdp5xs6rgdp5xs6rgdp5xs6rgdp5xs3gyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3r8e6ds09klfqfz4xrslsnexhkyspzjpntz0u6mkmdcy0f37r948hrd2tmgpfzvpqgp04uyqqxprf2kusquua06c",
      "ref": "7W301-Z651K",
      "network": "eip155:8453",
      "asset": "eip155:8453/erc20:0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
      "amount": "100000000",
      "kind": "single",
      "livemode": true,
      "status": "paid",
      "amount_status": "paid",
      "settlement_status": "none",
      "received": { "confirmed": "100000000", "pending": "0" },
      "metadata": { "cart": "4411" },
      "sequence": 3
    },
    "transfer": {
      "network": "eip155:8453",
      "tx_hash": "0x5e1d3a76fbf824220eafc8c79ad578ad2b67d01b0c2425e2ac88d8e1ab5e6e2c",
      "asset": "eip155:8453/erc20:0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
      "amount": "100000000",
      "from": "eip155:8453:0x2222222222222222222222222222222222222222",
      "status": "confirmed",
      "block_time": "2025-12-31T10:22:07Z"
    }
  }
}
```

The example leaves out some fields of the payment. The [API reference](/api#event-payment-confirmed) has all of them.

## Event types

| Type | When zkpay sends it |
| --- | --- |
| `payment.seen` | A transfer is on the network but not confirmed. A payment channel sends one for each transfer |
| `payment.confirmed` | The payment is paid. A payment channel sends one for each confirmed transfer |
| `payment.partial` | A transfer is confirmed, but the payment is still short. Not sent while the total is below the [minimum](/amounts#minimum-amounts) |
| `payment.overpaid` | More than the amount is confirmed |
| `payment.dropped` | The network undid a transfer before it was confirmed |
| `payment.wrong_asset` | Another coin from [the list](/amounts#networks-and-coins) arrived. Other tokens send no event |
| `payment.wrong_network` | The money arrived on another network of the same family |
| `payment.forwarded` | The money reached your wallet |
| `payment.deferred` | The money could not be forwarded and is still at the payment address |
| `destination.changed` | The owner wallet added, changed or retired a destination |
| `webhook.ping` | A test of your endpoint |

## Retries

If your server does not respond with a 2xx within 5 seconds, zkpay sends the event again: after 10 seconds, 30 seconds, 2 minutes and 5 minutes, and then about every half hour. It stops after 20 attempts, which is about seven and a half hours.

An endpoint that fails for an hour gets the status `failing`. From then on each event has one attempt left, and that includes the events that were waiting. The first 2xx from your server brings everything back to normal.

So if your server was down for more than an hour, some events will not come by themselves. With an account, every event stays in the dashboard, where you can send it again, and in the [API](/api#get-v2-events). Without one, read the payment with [`GET /v2/payments/{id}`](/api#get-v2-payments-id).

## Find out why an event fails

The dashboard shows the last error of each event, and [`GET /v2/events/{id}`](/api#get-v2-events-id) lists the attempts one by one.

| Last error | Usual cause |
| --- | --- |
| `http_400` | Your own check refused the event. The table below says why |
| `http_401`, `http_403` | A login, a firewall or a CSRF check stands in front of the route |
| `redirect_not_followed` | The address redirects. Register the final one |
| `timeout` | Your code does slow work before it responds |
| `dns_failed` | The name of your server does not resolve |
| `network_error` | The connection failed, for example because of an expired certificate |

When the SDK refuses an event, it throws a `WebhookVerificationError` with one of these codes:

| Code | Usual cause |
| --- | --- |
| `bad_signature` | Something parsed the body first. In Express use `express.raw` on this route, before `express.json` |
| `stale_timestamp` | The clock of your server is more than 5 minutes off, or you replayed an old request |
| `payment_id_mismatch` | You did not save the payment id before the customer paid, or the payment is not yours |
| `merchant_mismatch` | `ZKPAY_MERCHANT_ID` belongs to another account (an empty string throws `SdkConfigError`) |
| `terms_mismatch` | A value in `expected` (`network`, `asset`, `amount`, or `destination`) does not match the payment |

## The signature in detail

You need this only if your language has no example above. Every request has three headers:

```text
webhook-id: evt_01KDSYWEJRNZNVM0JSY01JJQXD
webhook-timestamp: 1767176551
webhook-signature: eip712v1,<signer>,<signature>
```

The signature is EIP-712 typed data. The domain has the name `zkpay-webhook` and the version `1`, and no other field. The type is `Webhook(string id,uint64 timestamp,bytes32 bodyHash)`, where `bodyHash` is the Keccak-256 hash of the raw body.

While zkpay changes its key, `webhook-signature` holds several entries with a space between them. Accept the event if one of them is from the signer that you know, and skip entries with another scheme than `eip712v1`.

The SDK has two more rules, which the examples above leave out: the `id` in the body has to be the `webhook-id`, and the `s` value of the signature has to be in the lower half of the curve order.

The [spec repository](https://github.com/zkpaycc/spec/tree/main/vectors/webhooks) has signed bodies to test your own code with, valid and forged.
