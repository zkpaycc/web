# API basics

The API lives at `https://api.zkpay.cc/v2`. The [first guide](/) creates a payment with curl and with the SDK. The [API reference](/api) lists every route, and the [OpenAPI document](https://api.zkpay.cc/v2/openapi.json) behind it is there for code generators.

## Keys

Anyone can create a payment and read one by its id without a key. Listing your own payments needs one:

```sh
curl https://api.zkpay.cc/v2/payments \
  -H "Authorization: Bearer $ZKPAY_API_KEY"
```

Create keys in the [dashboard](https://app.zkpay.cc). A `zk_test_` key only sees testnets and a `zk_live_` key only sees mainnets. Creating a payment with the wrong one gives `403` with the code `forbidden` and `details.reason` `key_mode_mismatch`.

A key can create payments, read your payments, events and forwards, and note how you closed a payment by hand. It cannot change your account. Adding a webhook endpoint or a destination takes a sign-in to the dashboard with the owner's wallet. The [API reference](/api) says for each route whether it takes a key, a sign-in or nothing.

## Errors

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

Match on `code`. The `message` is for people and can change. Send us the `request_id` when you ask for help.

`param` names the field to fix. These are the ones you are most likely to see when you create a payment. `invalid_request` comes with status 400, the others with 422:

| `code` | Why |
| --- | --- |
| `invalid_request` | A field is missing or malformed, such as an `amount` with a decimal point, or no `destination` without a key |
| `invalid_request` | Your account has several active wallets for the network and you did not say which with `destination` |
| `invalid_request` | You sent an `id` together with `network`, `asset`, `amount`, `destination` or `quote_expiry`. The id already holds them |
| `destination_not_pinned` | With a key: you did not sign for this wallet in the dashboard, or have none for the network |
| `asset_not_supported` | The network does not have this coin. The message lists the ones it has |
| `network_not_active` | The network is not open for payments |

## Retrying a request

Send an `Idempotency-Key` header when you create a payment. For 24 hours the same key and body give back that payment as it is now, with `Idempotent-Replayed: true`, instead of creating another one. The same key with another body gives `409 idempotency_conflict`. No other route takes the header.

## Limits

| Route | Limit |
| --- | --- |
| Creating payments | 10 requests in 10 seconds per IP, with or without a key |
| Creating payments with a key | 600 a minute per merchant |

The first limit answers `429` with an HTML page instead of the error above, so do not assume the body is JSON.

## Lists

A list answers `{ "data": [...], "next_cursor": "..." }`. Pass `next_cursor` back as `cursor` for the next page, until it is `null`. `limit` is 25 unless you set it, or 50 for events, and 100 at most.

## New values

A network, asset, status, event type or error code you have never seen can appear at any time. Treat them as plain strings and have a default case.
