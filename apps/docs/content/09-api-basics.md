# API basics

The API lives at `https://api.zkpay.cc/v2`. The [first guide](/) creates a payment with curl and with the SDK. The [API reference](/api) lists every route, and the [OpenAPI document](https://api.zkpay.cc/v2/openapi.json) behind it is there for code generators.

## Keys

Anyone can create a payment and read one by its id without a key. Listing your own payments needs one:

```sh
curl https://api.zkpay.cc/v2/payments \
  -H "Authorization: Bearer $ZKPAY_API_KEY"
```

Create keys in the [dashboard](https://app.zkpay.cc). A `zk_test_` key only sees testnets and a `zk_live_` key only sees mainnets. Each network family has one active destination wallet per account.

## Checkout and channel fields

When creating a payment with `POST /v2/payments`, you can also set:

- `redirect_url`: return link shown after payment completes (or is detected when Fast Return is active).
- `cancel_url`: back link shown before payment is sent.
- `return_on`: `'detected'` or `'confirmed'` override for Fast Return.
- `auto_redirect_seconds`: `0` to `30` seconds before checkout automatically navigates to `redirect_url`.
- `reuse_channel`: boolean; with `kind: 'per_customer'` and `reference_id`, atomically returns the existing active channel for the same `(reference_id, network, asset, destination)`.

Manage account-wide defaults via `GET` and `PATCH /v2/merchant/settings` (`fast_return_mode`, `fast_return_max_usd_cents`, `auto_redirect_seconds`, `default_redirect_url`, `default_cancel_url`, `tolerance_bps`).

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

| `code` | Why |
| --- | --- |
| `invalid_request` | A field is missing or malformed, such as an `amount` with a decimal point, or no `destination` without a key |
| `invalid_request` | You sent an `id` together with `network`, `asset`, `amount`, `destination` or `quote_expiry`. The id already holds them |
| `destination_not_pinned` | With a key: you did not sign for this wallet in the dashboard, or have none for the network |
| `asset_not_supported` | The network does not have this coin. The message lists the ones it has |
| `network_not_active` | The network is not open for payments |

## Retrying a request

Send an `Idempotency-Key` header when you create a payment. For 24 hours the same key and body give back that payment as it is now, with `Idempotent-Replayed: true`.

## Limits

| Route | Limit |
| --- | --- |
| Creating payments | 10 requests in 10 seconds per IP, with or without a key |
| Creating payments with a key | 600 a minute per merchant |

## Lists

A list answers `{ "data": [...], "next_cursor": "..." }`. Pass `next_cursor` back as `cursor` for the next page, until it is `null`.
