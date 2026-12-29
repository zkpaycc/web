import type { Payment } from '@zkpay/sdk';
import type { MintedId } from '@zkpay/sdk/mint';
import { beforeAll, describe, expect, it } from 'vitest';
import { IN_ENGLISH } from '../../test/english.ts';
import { paymentAnswer, transferAnswer } from '../../test/payment-answer.ts';
import { evmNetworkOf, mint } from '../../test/payments.ts';
import { progressOf } from '../payment-progress.ts';
import { runPaymentPipeline, type VerifiedPayment } from '../pipeline.ts';
import { describeStatus, type StatusAnswers } from './status-text.ts';

const ON_ETHEREUM = { match: 'wrong_network', network: 'eip155:1' } as const;
const ETH_ON_BASE = 'eip155:8453/slip44:60';

async function verify(minted: MintedId): Promise<VerifiedPayment> {
  const verified = await runPaymentPipeline(minted.id, { openReader: () => evmNetworkOf(minted) });
  if (!verified.ok) throw new Error(`Stopped: ${verified.stop.kind}`);
  return verified;
}

const answersFor = (verified: VerifiedPayment, payment: Payment | null, highestBalance = 0n): StatusAnswers =>
  describeStatus(
    progressOf({ asked: verified.decoded.terms.amount, payment, highestBalance }),
    payment,
    verified,
    IN_ENGLISH,
  );

const confirmed = (amount: string): Pick<Payment, 'received'> => ({ received: { confirmed: amount, pending: '0' } });

let minted: MintedId;
let verified: VerifiedPayment;
beforeAll(async () => {
  minted = await mint();
  verified = await verify(minted);
});

describe('what the payer reads about a payment that zkpay knows', () => {
  const answers = (changes: Partial<Payment>): StatusAnswers => answersFor(verified, paymentAnswer(minted, changes));

  it.each([
    [
      'names what is missing and where to send it',
      { status: 'partial', ...confirmed('20000000') },
      { happened: 'Received 20.00 USDC of 25.00 USDC', next: 'Send 5.00 USDC more to the same address, on Base.' },
    ],
    [
      'names what was sent too much',
      { status: 'overpaid', ...confirmed('26500000') },
      { happened: 'Paid - you sent 1.50 USDC more than asked' },
    ],
    [
      'names the smallest amount that zkpay sends on',
      { status: 'below_minimum', ...confirmed('400000') },
      { happened: 'We received 0.40 USDC', safe: expect.stringMatching(/^Amounts under \d+\.\d\d USDC wait /) as string },
    ],
    [
      'names the other coin that arrived',
      {
        status: 'wrong_asset',
        transfers: [transferAnswer('70000000000000000', { match: 'wrong_asset', asset: ETH_ON_BASE })],
      },
      { happened: "We received 0.07 ETH, which this payment didn't ask for" },
    ],
    [
      'gives a coin that the registry does not list no name',
      { status: 'wrong_asset', transfers: [transferAnswer('7', { match: 'wrong_asset', asset: 'eip155:8453/erc20:0x99' })] },
      { happened: "We received a coin that this payment didn't ask for" },
    ],
    [
      'names the network that the money is on',
      { status: 'wrong_network', transfers: [transferAnswer('25000000', ON_ETHEREUM)] },
      { happened: expect.stringMatching(/ on Ethereum instead of Base$/) as string },
    ],
    [
      'repeats a status that is newer than this page',
      { status: 'future_status' as Payment['status'] },
      { happened: 'Status: future_status' },
    ],
  ] as const)('%s', (_case, changes, expected) => {
    expect(answers(changes)).toMatchObject(expected);
  });

  it('says whether the money is still at the payment address or with the recipient', () => {
    const paid = { status: 'paid', ...confirmed('25000000') } as const;

    expect(answers({ ...paid, settlement_status: 'pending' }).safe).toMatch(/^Confirmed at the payment address, /);
    expect(answers({ ...paid, settlement_status: 'forwarded' }).safe).toBe("It's with the recipient.");
  });

  it('has nothing that this page cannot see', () => {
    expect(answers({ status: 'waiting' }).blindSpot).toBeUndefined();
  });
});

describe('what the payer reads about money on another network', () => {
  const onSepolia = async (network: string): Promise<StatusAnswers> => {
    const testPayment = await mint({ network: 'eip155:84532' });
    const transfers = [transferAnswer('25000000', { match: 'wrong_network', network })];
    return answersFor(await verify(testPayment), paymentAnswer(testPayment, { status: 'wrong_network', transfers }));
  };

  it('says that the recipient can collect it where the same contract exists', async () => {
    const { safe, next } = await onSepolia('eip155:11155111');

    expect(safe).toContain("can only go to the recipient's address on Ethereum Sepolia");
    expect(next).toContain('They can send it on');
  });

  it('promises nothing where it does not', async () => {
    const { safe, next } = await onSepolia('eip155:1');

    expect(safe).toContain("zkpay can't move it there");
    expect(next).toBe('Contact the seller.');
  });
});

describe('what the payer reads when only the network answers', () => {
  it('says what this page cannot see before anything has arrived', () => {
    expect(answersFor(verified, null).blindSpot).toMatch(/^This page only sees money that is still at the payment address\./);
  });

  it('says the same about a part, because the rest may have been paid and forwarded', () => {
    expect(answersFor(verified, null, 15_000_000n).blindSpot).toMatch(/^This page only sees money that is still /);
  });

  it('adds that zkpay is down when it should have answered', () => {
    const { blindSpot } = answersFor({ ...verified, apiDegraded: true }, null);

    expect(blindSpot).toMatch(/^Live status from zkpay is unavailable\. This page only sees money /);
  });

  it('leaves the confirmation to the wallet, because nobody tells this page', () => {
    expect(answersFor(verified, null, 25_000_000n)).toEqual({
      happened: 'We see your payment: 25.00 USDC',
      safe: "It's at the payment address, which can only pay the recipient.",
      next: 'Nothing to do. Your wallet shows when the network has confirmed it.',
    });
  });

  it('does not say whose money has arrived when the payment takes any amount', async () => {
    const anyAmount = await verify(await mint({ amount: null }));

    expect(answersFor(anyAmount, null, 5_000_000n)).toMatchObject({
      happened: 'Money has arrived at this address',
      next: 'Your wallet shows whether your own payment went through.',
    });
  });
});
