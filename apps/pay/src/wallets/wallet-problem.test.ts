import { NotSentError, SolanaNodeError } from '@zkpay/wallets';
import { describe, expect, it } from 'vitest';
import { explainWalletError } from './wallet-problem.ts';

describe('explainWalletError', () => {
  it.each([
    ['the EIP-1193 code', { code: 4001, message: 'User rejected the request.' }],
    ['the code alone', { code: 4001 }],
    ['the words of Phantom', new Error('User rejected the request.')],
    ['the words of MetaMask', new Error('MetaMask Tx Signature: User denied transaction signature.')],
    ['the words of Slush', new Error('Rejected from user')],
    ['the words of others', new Error('Transaction was cancelled')],
    ['a text instead of an error', 'Transaction declined'],
    ['the reason that our library names', new NotSentError('declined', 'Refusé')],
  ])('knows a payer who said no, from %s', (_from, error) => {
    expect(explainWalletError(error)).toEqual({ kind: 'cancelled' });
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
