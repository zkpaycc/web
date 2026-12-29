# API basics

The API is at `https://api.zkpay.cc/v2`. It takes and returns JSON, and it works from any language. The [API reference](/api) has every route, and code generators can read the [OpenAPI document](https://api.zkpay.cc/v2/openapi.json).

## Authenticate

Anyone can create a payment and read one by its id without a key. Everything about your account needs an API key, which you create under [API keys](https://app.zkpay.cc/developers/keys):

```sh
curl https://api.zkpay.cc/v2/payments \
  -H "Authorization: Bearer $ZKPAY_API_KEY"
```

| Key | Works with |
| --- | --- |
| `zk_test_...` | Testnets only |
| `zk_live_...` | Mainnets only |

Each key has scopes, such as `payments:read`. The reference says for each route which one it needs. Keep keys on your server, and revoke one in the dashboard if it leaks.

With a key you can leave `destination` out of a payment. zkpay then uses the active [destination](/destinations) of your account. The payment shows up in your dashboard, and its events go to your webhook endpoints.

## Put your own data on a payment

| Field | What it is for |
| --- | --- |
| `reference_id` | Your label, such as an order number. Only you can see it. Needs a key |
| `metadata` | Notes as text values. Everyone who has the payment id can read them, so leave out personal data |

## Retry a request safely

If a connection breaks while you create a payment, you do not know whether it worked. Send an `Idempotency-Key` and repeat the request:

```sh
curl https://api.zkpay.cc/v2/payments \
  -H "Authorization: Bearer $ZKPAY_API_KEY" \
  -H "Idempotency-Key: ORD-4411" \
  -H "Content-Type: application/json" \
  -d '{
    "network": "base-sepolia",
    "asset": "USDC",
    "amount": "10000000",
    "reference_id": "ORD-4411"
  }'
```

For 24 hours the same key with the same body returns the same payment, as it is now, with the header `Idempotent-Replayed: true`. The same key with another body is refused with `idempotency_conflict`.

The SDK does this by itself: it creates the payment id first and repeats a broken request with the same id. If `createPayment` still ends in a `TransportError`, look for the payment with `getPayment(error.paymentId)` before you create another one.

## Handle errors

Every error has the same shape and an HTTP status of 4xx or 5xx:

```json
{
  "error": {
    "code": "invalid_id",
    "message": "The id text mixes upper and lower case.",
    "param": "id",
    "request_id": "req_01JF9Q2Z8K3M4N5P6R7S8T9V0W",
    "details": { "reason": "ID_TEXT_CASE" }
  }
}
```

Use `code` in your program. `message` is for people and can change. [Error codes](/errors) lists all of them. When you ask us for help, send the `request_id`.

## Rate limits

| What | Limit |
| --- | --- |
| Creating payments | 10 requests in 10 seconds for each IP address |
| Creating payments with a key | 600 a minute for each account |
| Downloading exports | 10 files a minute |

Above a limit you get a 429 with the code `rate_limited`. Wait for the number of seconds in the `Retry-After` header.

## Read a list

A list has the items in `data`, newest first, and a `next_cursor`:

```json
{ "data": [], "next_cursor": null }
```

Pass `next_cursor` as `cursor` to get the next page, until it is `null`. `limit` sets how many items a page has.

## Read a payment often

A payment has an `ETag` header. Send it back as `If-None-Match`, and you get an empty 304 response as long as nothing changed. To follow a payment live in a browser, use [`watchZkpayPayment`](/checkout-and-embed#follow-a-payment-on-your-own-page).

## Expect additions

New fields, event types, statuses and error codes can be added at any time. Ignore what you do not know instead of failing on it.
