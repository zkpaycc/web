# API basics

The API lives at `https://api.zkpay.cc`, and every path starts with `/v2`. The SDK covers what most shops need, so call the API directly only when it does not. The [API reference](/api) lists every route, and the [OpenAPI document](https://api.zkpay.cc/v2/openapi.json) behind it is there for code generators.

## Keys

Anyone can register a payment and read one by its id without a key. Listing your own payments needs one:

```sh
curl https://api.zkpay.cc/v2/payments \
  -H "Authorization: Bearer $ZKPAY_API_KEY"
```

Create keys in the [dashboard](https://app.zkpay.cc). A `zk_test_` key only sees testnets and a `zk_live_` key only sees mainnets. Using the wrong one gives `403` with `key_mode_mismatch`. A key can read and register payments. It cannot change where your money goes.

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

## Retrying a request

Send an `Idempotency-Key` header with a POST. For 24 hours the same key and body give back the first answer, with `Idempotent-Replayed: true`. The same key with another body gives `409 idempotency_conflict`.

## Limits

| Route | Limit |
| --- | --- |
| Registering payments and orders | 10 requests in 10 seconds per IP, with or without a key |
| Registering payments with a key | 600 a minute per merchant |

The first limit answers `429` with an HTML page instead of the error above, so do not assume the body is JSON.

## Lists

A list answers `{ "data": [...], "next_cursor": "..." }`. Pass `next_cursor` back as `cursor` for the next page, until it is `null`. `limit` is 25 unless you set it, and 100 at most.

## New values

A network, asset, status, event type or error code you have never seen can appear at any time. Treat them as plain strings and have a default case.
