import type { Payment } from '@zkpay/sdk';
import { bytesToHex } from 'viem';
import { sumOf, type VerifiedPayment } from '../../pipeline.ts';
import { readPriceHold } from '../../price-hold.ts';

export function toHexTag(tag: number): string {
  return `0x${tag.toString(16).padStart(2, '0')}`;
}

export function summarise(payment: VerifiedPayment, known: Payment | undefined): string {
  const { balances, coin, crossCheck, decoded, deposit, destination, display } = payment;
  const { amount, quoteExpiry } = decoded.terms;
  const summary = {
    ref: payment.paymentRef,
    digest: payment.digestHex,
    format: decoded.format,
    family: decoded.familyName,
    family_known: decoded.familyKnown,
    scheme: `${decoded.familyName ?? 'unknown'}/${String(decoded.fields.scheme)}`,
    scheme_known: decoded.schemeKnown,
    payable: decoded.payable,
    network: display.caip2,
    network_ref_hex: bytesToHex(decoded.fields.networkRef),
    anchor_hex: bytesToHex(decoded.fields.anchor),
    nonce_hex: bytesToHex(decoded.fields.nonce),
    asset: display.caip19,
    symbol: coin.symbol ?? null,
    expected_amount_atomic: amount?.toString() ?? null,
    quote_expiry: quoteExpiry === undefined ? null : (readPriceHold(quoteExpiry).until?.toISOString() ?? null),
    quote_expiry_seconds: quoteExpiry?.toString() ?? null,
    unknown_terms: decoded.unknownTerms.map(({ tag, mustUnderstand, value }) => ({
      tag: toHexTag(tag),
      must_understand: mustUnderstand,
      value_hex: bytesToHex(value),
    })),
    ...(balances.length === 0
      ? { on_chain_balance_status: 'unavailable' }
      : { on_chain_balance_atomic: sumOf(balances).toString() }),
    balance_forms: balances.flatMap(({ parts, amount: held, account = null }) =>
      parts === undefined
        ? [{ form: 'balance', amount_atomic: held.toString(), account }]
        : Object.entries(parts).map(([form, partAmount]) => ({
            form,
            amount_atomic: partAmount.toString(),
            account,
          })),
    ),
    payment_address: deposit.address,
    bound_destination: destination,
    anchor_verified: true,
    cross_check: crossCheck.kind,
    rpc_source: payment.activeRpcUrl ?? null,
    api_status: known?.status ?? null,
    settlement_status: known?.settlement_status ?? null,
  };
  return JSON.stringify(summary, null, 2);
}
