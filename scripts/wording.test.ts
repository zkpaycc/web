import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { findWording, scanWording } from './check-wording.ts';

const ROOT = path.resolve(import.meta.dirname, '..');

describe('wording check', () => {
  it('finds nothing in the apps, the packages and the README', () => {
    expect(scanWording(ROOT)).toEqual([]);
  });

  it.each([
    'zkpay takes 0.5% when funds are forwarded',
    'zkpay forwards USDC once 1.00 is waiting',
    'so zkpay only forwards a payment above a minimum',
    'New payout destination address',
    'Forwards (Payouts) ledger',
    'payment links, webhooks, and settlements.',
    '<th>Settlement</th>',
    'zkpay is a payment processor',
    'the payment gateway for crypto',
    'a platform that enables payments',
    'our contracts are formally verified',
    'We support all tokens on every network',
    'Our contracts are audited.',
    'Copy this key now \u2014 it will never be shown again',
    'Enter decimals (0\u201318)',
  ])('refuses "%s"', (text) => {
    expect(findWording(text)).toHaveLength(1);
  });

  it.each([
    'zkpay never holds or controls the money',
    'The contract pays zkpay a 0.5% fee when it forwards the money',
    'zkpay sends a webhook when a payment changes',
    'Is zkpay a payment processor?',
    'The contracts are not audited yet',
    'Have the contracts been audited?',
    'eip155/1 is [audited](https://zkpay.cc/audits/eip155-1.pdf)',
    'payment.settlements.map((settlement) => settlement.tx_hash)',
    "payment.settlement_status === 'settled'",
    'emits PayoutDeferred',
  ])('accepts "%s"', (text) => {
    expect(findWording(text)).toEqual([]);
  });
});
