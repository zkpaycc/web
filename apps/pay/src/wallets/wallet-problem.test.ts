import { NotSentError, SolanaNodeError } from '@zkpay/wallets';
import { describe, expect, it } from 'vitest';
import { explainWalletError } from './wallet-problem.ts';

describe('explainWalletError', () => {
  it('knows a payer who said no', () => {
    expect(explainWalletError(new NotSentError('declined', 'Refusé'))).toEqual({ kind: 'cancelled' });
  });

  it.each([
    'Certificate is cancelled due to congestion on shared objects',
    'Transaction is rejected as invalid by more than 1/3 of validators by stake (non-retriable).',
    'Transaction rejected: already known',
  ])('does not take the no of the network for that of the payer: %s', (message) => {
    expect(explainWalletError(new Error(message))).toEqual({ kind: 'failed', detail: message });
  });

  it.each([
    ['stayed', new NotSentError('wrong-network', 'Wallet is on chain 1, expected chain 8453.')],
    ['not_enough', { code: -32_000, message: 'insufficient funds for gas * price + value' }],
    ['not_enough', new Error('Not enough SOL to pay the network fee')],
    ['not_enough', new NotSentError('not-enough', 'The network refuses this payment.')],
    ['not_enough', new NotSentError('refused', 'Transaction simulation failed: Insufficient funds for fee')],
    ['too_small', new NotSentError('too-small', 'The network refuses this payment.')],
    ['recipient_frozen', new NotSentError('recipient-frozen', 'The network refuses this payment.')],
    ['changed', new NotSentError('changed', 'Your wallet changed this payment.')],
  ])('has its own words for "%s"', (kind, error) => {
    expect(explainWalletError(error)).toEqual({ kind });
  });

  it('passes on what a wallet says when it cannot explain that itself', () => {
    expect(explainWalletError({ code: -32_603, message: ' Internal JSON-RPC error. ' })).toEqual({
      kind: 'failed',
      detail: 'Internal JSON-RPC error.',
    });
  });

  it.each([
    new NotSentError('other', 'Unlock Phantom first.'),
    new NotSentError('no-account', 'Phantom opened no account.'),
    new NotSentError('unsupported', 'Phantom does not support Solana transaction signing'),
  ])('passes on why nothing was sent when it lies with the wallet: $reason', (error) => {
    expect(explainWalletError(error)).toEqual({ kind: 'failed', detail: error.message });
  });

  describe.each(['Transaction cancelled, request denied', 'Your wallet is locked. Enter your recovery phrase'])(
    'the words "%s"',
    (message) => {
      it.each([
        ['a node that answers a question', new SolanaNodeError(200, { code: -32_002, message })],
        ['a node that refuses the transaction', new NotSentError('refused', message)],
        ['the last of several nodes', new NotSentError('no-node', message)],
        ['the network that let it fail', new NotSentError('failed', message)],
      ])('are not taken for those of the wallet when they come from %s', (_source, error) => {
        expect(explainWalletError(error)).toEqual({ kind: 'failed' });
      });
    },
  );

  it.each([undefined, null, {}, { message: 42 }, new Error('  ')])('has nothing to pass on from %o', (error) => {
    expect(explainWalletError(error)).toEqual({ kind: 'failed' });
  });
});
