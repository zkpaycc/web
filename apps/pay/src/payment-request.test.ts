import type { PaymentRequest } from '@zkpay/core';
import type { MintedId } from '@zkpay/sdk/mint';
import { describe, expect, it } from 'vitest';
import { SOLANA, SUI, mint, termsOf } from '../test/payments.ts';
import { paymentRequestFor } from './payment-request.ts';

function requestFor({ id, deposit }: MintedId, amount: bigint | undefined, isSuiPayVerified?: boolean): PaymentRequest {
  return paymentRequestFor({ ...termsOf(id), deposit }, amount, isSuiPayVerified);
}

const uriOf = (request: PaymentRequest): string => (request.kind === 'uri' ? request.uri : `only ${request.address}`);

describe('what a wallet is asked for', () => {
  it('is the token, the address and what the payer still has to send on an EVM network', async () => {
    const payment = await mint();

    expect(uriOf(requestFor(payment, 5_000_000n))).toBe(
      `ethereum:0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913@8453/transfer?address=${payment.deposit.address}&uint256=5000000`,
    );
  });

  it('is no amount when the payer chooses it', async () => {
    const payment = await mint({ asset: 'ETH', amount: null });

    expect(uriOf(requestFor(payment, undefined))).toBe(`ethereum:${payment.deposit.address}@8453`);
  });

  it.each([SOLANA, SUI])('is the bare address on %s', async (network) => {
    const payment = await mint({ network });

    expect(requestFor(payment, 5_000_000n)).toEqual({ kind: 'address', address: payment.deposit.address });
  });

  it('never names a Sui registry, which could keep the money away from the payment address', async () => {
    const payment = await mint({ network: SUI });
    const uri = uriOf(requestFor(payment, 5_000_000n, true));

    expect(uri).toMatch(/^sui:pay\?/);
    expect(uri).toContain(payment.deposit.address);
    expect(uri).not.toMatch(/registry=/i);
  });

  it.each([
    ['pays another address', { kind: 'uri', uri: 'ethereum:0xdead', address: '0xdead' }],
    ['names a registry', { kind: 'uri', uri: 'sui:pay?receiver=0x1&registry=0x2' }],
  ] as const)('is the bare address instead of one that %s', async (_case, wrong) => {
    const { id, deposit } = await mint();
    const terms = termsOf(id);
    const adapter = { ...terms.adapter, paymentRequest: () => ({ address: deposit.address, ...wrong }) };

    expect(paymentRequestFor({ ...terms, adapter, deposit }, 1n)).toEqual({ kind: 'address', address: deposit.address });
  });
});
