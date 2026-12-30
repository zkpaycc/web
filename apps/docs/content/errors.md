# Error codes

Every error has a `code` for your program and a `message` for you. This page lists each code, what causes it and how to fix it. The [shape of an error](/api-basics#handle-errors) is the same on every route.

An error from the SDK is a `ZkpayApiError` with the same `code`:

```ts
import { API_ERROR_CODES, ZkpayApiError, createZkpay } from '@zkpay/sdk';

const zkpay = createZkpay({
  apiKey: process.env.ZKPAY_API_KEY!,
});

try {
  await zkpay.createPayment({ network: 'base-sepolia', asset: 'USDC', amount: '10000000' });
} catch (error) {
  if (error instanceof ZkpayApiError && error.code === API_ERROR_CODES.networkNotActive) {
    console.log('This network is not open.');
  } else {
    throw error;
  }
}
```

## Any request

| Code | Status | Cause and fix |
| --- | --- | --- |
| `invalid_request` | 400 | A field is missing, malformed or does not fit the others. `param` names it. With `reuse_channel` the status is 422 |
| `request_too_large` | 413 | The body is larger than 16 KB |
| `unauthorized` | 401 | The API key or the sign-in token is missing, wrong, expired or revoked |
| `forbidden` | 403 | The key lacks the scope, or your role in the team does not allow this. With `key_mode_mismatch` in `details.reason`, you used a test key for a mainnet or a live key for a testnet |
| `no_merchant` | 403 | The wallet that signed in has no account yet. Create one in the dashboard |
| `not_found` | 404 | Nothing has this id, or it belongs to another account |
| `rate_limited` | 429 | Too many requests. Wait for the seconds in `Retry-After` |
| `internal_error` | 500 | Something broke on our side. Try again, and [send us](https://zkpay.cc/support) the `request_id` if it stays |
| `service_unavailable` | 503 | zkpay cannot do this right now. Try again after the seconds in `Retry-After` |

## Creating a payment

| Code | Status | Cause and fix |
| --- | --- | --- |
| `network_not_active` | 422 | The network is not open for payments |
| `asset_not_supported` | 422 | The network does not have this coin. `message` names the ones it has |
| `kind_not_supported` | 422 | `kind` is not `single` or `per_customer`, or it is `single` without an `amount` |
| `quote_expired` | 422 | `quote_expiry` is less than a minute away or in the past |
| `destination_invalid` | 422 | The wallet is not a valid address, or it belongs to another network |
| `destination_rejects_native` | 422 | The wallet is a contract that refuses the network's own coin. [Use another one](/destinations) |
| `destination_managed_by_account` | 409 | With a key, leave `destination` out: your account always uses its active destination from the dashboard |
| `destination_not_pinned` | 422 | With a key: you have no active destination for this network yet, or a pre-minted `id` does not pay your active destination. Set it in the dashboard |
| `idempotency_conflict` | 409 | You used the same `Idempotency-Key` for another request |
| `webhook_url_not_allowed` | 422 | `webhook_url` is not a public `https` address |
| `webhook_url_requires_endpoint` | 422 | Legacy code, no longer returned. `webhook_url` is now allowed with or without a key and overrides dashboard endpoints for that payment |

A payment with a `webhook_url` can also fail with [`endpoint_unreachable`](#webhook-endpoints-and-events).

## Registering your own id

These come up when you [create the id yourself](/verify-ids#create-an-id-without-zkpay).

| Code | Status | Cause and fix |
| --- | --- | --- |
| `invalid_key` | 400 | This is not a complete `zkpay1` id. Check that it was not cut off |
| `invalid_id` | 400 | The id is damaged. `details.reason` says how |
| `deposit_mismatch` | 409 | Your `deposit_address` is not the one that the id leads to. Do not show it to anyone, and update your SDK |
| `payment_already_registered` | 409 | This id is registered already, by another account or without a key |
| `unknown_term` | 422 | The id has a term that zkpay does not know |
| `unsupported_family` | 422 | zkpay does not support this kind of network |
| `unsupported_scheme` | 422 | zkpay does not support this contract version on the network |
| `unsupported_anchor` | 422 | The id names a contract that is not ours. Update your SDK |
| `scheme_issuance_closed` | 422 | This contract version takes no new payments. Update your SDK |

## Webhook endpoints and events

| Code | Status | Cause and fix |
| --- | --- | --- |
| `endpoint_unreachable` | 422 | Your server did not respond within 5 seconds or refused the request. A new endpoint has to answer `webhook.ping` with a 2xx, and a `webhook_url` has to pass a [test request](/webhooks#add-an-endpoint) |
| `too_many_endpoints` | 409 | An account can have 20 endpoints. Delete one first |
| `endpoint_inactive` | 409 | The endpoint is deleted |
| `delivery_in_progress` | 409 | The event is being sent right now. Wait until that is done |

## Account, destinations and team

| Code | Status | Cause and fix |
| --- | --- | --- |
| `action_signature_required` | 403 | The owner wallet has to sign this change. Get the text from [`POST /v2/auth/actions`](/api#post-v2-auth-actions) |
| `action_signature_invalid` | 403 | The signature does not match the text or the wallet, or it was used before |
| `siwe_invalid` | 401 | The signed sign-in message is wrong or too old. Start with a new nonce |
| `siwe_chain_unsupported` | 401 | You cannot sign in with a wallet on this network |
| `destination_already_active` | 409 | This wallet is your active destination already, or somebody changed it in the meantime |
| `destination_already_retired` | 409 | You retired this destination before |
| `wallet_already_linked` | 409 | The wallet belongs to a team already |
| `owner_not_removable` | 409 | The owner wallet cannot be removed from the team |
| `role_not_allowed` | 422 | You can only invite staff, not another owner |

New codes can be added at any time. Handle one that you do not know by its HTTP status.
