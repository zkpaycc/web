import type { Balance, Eip155Reader } from '@zkpay/core';
import type { VerifiedPayment } from './address-check.ts';
import { firstAnswer, type NetworkSource, type SourceAnswer } from './network-sources.ts';

export type Balances = SourceAnswer<readonly Balance[]>;

type FundedPayment = Pick<VerifiedPayment, 'adapter' | 'deposit' | 'display' | 'family'>;

export function sumOf(balances: readonly Balance[]): bigint {
  return balances.reduce((sum, { amount }) => sum + amount, 0n);
}

/** Undefined when no source tells what the payment address holds. */
export function readBalances(payment: FundedPayment & Pick<VerifiedPayment, 'sources'>): Promise<Balances | undefined> {
  return firstAnswer(payment.sources, ({ reader }) => readBalancesFrom(reader, payment));
}

export function readBalancesFrom(
  reader: NetworkSource['reader'],
  { adapter, deposit, display, family }: FundedPayment,
): Promise<readonly Balance[]> {
  const read = (from: unknown): Promise<readonly Balance[]> => adapter.readBalances(deposit, [display.assetRef], from);
  return family === 'eip155' ? withoutFailedCalls(reader as Eip155Reader, read) : read(reader);
}

/** `@zkpay/sdk` 2.2.0 takes a token balance on EVM for zero when the node can't tell it. */
async function withoutFailedCalls<Answer>(
  reader: Eip155Reader,
  read: (watched: Eip155Reader) => Promise<Answer>,
): Promise<Answer> {
  const failures: unknown[] = [];
  const answer = await read({
    getBalance: (address) => reader.getBalance(address),
    getCode: (address) => reader.getCode(address),
    call: (request) =>
      reader.call(request).catch((error: unknown) => {
        failures.push(error);
        throw error;
      }),
  });
  if (failures.length > 0) throw failures[0];
  return answer;
}
