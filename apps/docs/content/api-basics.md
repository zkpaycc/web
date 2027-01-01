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

With a key, leave `destination` out. zkpay uses your account's active [destination](/destinations) for that network, shows the payment in your dashboard, and sends its events to your webhook endpoints. Sending `destination` with a key fails with `destination_managed_by_account`.

## Put your own data on a payment

| Field | What it is for |
| --- | --- |
| `reference_id` | Your label, such as an order number, with up to 128 characters. Only you can see it. Needs a key |
| `metadata` | Up to 50 notes as text values, 4,096 bytes in all. Everyone who has the payment id can read them, so leave out personal data |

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

The SDK does this by itself. With a key it sends an `Idempotency-Key` and retries with the same key; without a key it creates the payment id first and retries with the same id. If `createPayment` still fails because nobody answered (`TransportError`) or the API was busy (`ZkpayApiError`), the payment may exist all the same. With a key, call `createPayment` again with the same options and `idempotencyKey: error.idempotencyKey`. Without one, look for the payment with `getPayment(error.paymentId)` before you create another one.

## Read the warnings

A payment can be created and still need your attention. The response then has `warnings`, each with a `code` and a `message`:

| Code | What it means |
| --- | --- |
| `below_sweep_threshold` | The amount is below the [minimum](/amounts#minimum-amounts), so the money waits at the payment address |
| `fields_ignored` | The payment existed already and stays as it is. `message` names the fields that changed nothing |
| `reference_id_not_stored` | You sent a `reference_id` without a key |
| `solana_unfunded_destination` | The wallet holds no SOL yet, and Solana refuses a first payment in SOL that is too small. `message` has the least amount |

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
| Creating payments without a key | 10 requests in 10 seconds for each IP address |
| Creating payments with a key | 600 a minute for each account |
| Getting a sign-in nonce | 10 requests in 10 seconds for each IP address |
| Downloading exports | 10 files a minute for each account |
| Sending events again | 60 an hour for each account |

Above any of these limits you get a 429 with the code `rate_limited` and the seconds to wait in the `Retry-After` header. A separate edge flood limit of 100 requests in 10 seconds for each IP address also protects `POST /v2/payments` and `GET /v2/auth/nonce` before requests reach the API; that response has no JSON body, so check the status first and wait 10 seconds.

## Read a list

A list has the items in `data`, newest first, and a `next_cursor`:

```json
{ "data": [], "next_cursor": null }
```

Pass `next_cursor` as `cursor` to get the next page, until it is `null`. `limit` sets how many items a page has, from 1 to 100. Without it a page has 25 items, or 50 for events.

## Read a payment often

A payment has an `ETag` header. Send it back as `If-None-Match`, and you get an empty 304 response as long as nothing changed. To follow a payment live in a browser, use [`watchZkpayPayment`](/checkout-and-embed#follow-a-payment-on-your-own-page).

## Expect additions

New fields, event types, statuses and error codes can be added at any time. Ignore what you do not know instead of failing on it.
