import { EvmNetworkMismatchError, SolanaNodeError } from '@zkpay/wallets';
import { describe, expect, it } from 'vitest';
import { explainWalletError } from './wallet-problem.ts';

const TAMPERED = "Your wallet changed this payment, so this page didn't send it. Copy the address instead.";

describe('explainWalletError', () => {
  it.each([
    ['the EIP-1193 code', { code: 4001, message: 'User rejected the request.' }],
    ['the code alone', { code: 4001 }],
    ['the words of Phantom', new Error('User rejected the request.')],
    ['the words of MetaMask', new Error('MetaMask Tx Signature: User denied transaction signature.')],
    ['the words of Slush', new Error('Rejected from user')],
    ['the words of others', new Error('Transaction was cancelled')],
    ['a text instead of an error', 'Transaction declined'],
  ])('knows a payer who said no, from %s', (_from, error) => {
    expect(explainWalletError(error)).toEqual({ kind: 'cancelled' });
  });

  it.each([
    ['stayed', new EvmNetworkMismatchError(8453, 1)],
    ['stayed', new EvmNetworkMismatchError(8453, null)],
    ['not_enough', { code: -32_000, message: 'insufficient funds for gas * price + value' }],
    ['not_enough', new Error('Not enough SOL to pay the network fee')],
    ['changed', new Error(TAMPERED)],
  ])('has its own words for "%s"', (kind, error) => {
    expect(explainWalletError(error)).toEqual({ kind });
  });

  it('passes on what a wallet says when it cannot explain that itself', () => {
    expect(explainWalletError({ code: -32_603, message: ' Internal JSON-RPC error. ' })).toEqual({
      kind: 'failed',
      detail: 'Internal JSON-RPC error.',
    });
  });

  it.each(['Transaction cancelled, request denied', 'Your wallet is locked. Enter your recovery phrase'])(
    'takes nothing that a node says for the words of the wallet: %s',
    (message) => {
      expect(explainWalletError(new SolanaNodeError(message))).toEqual({ kind: 'failed' });
    },
  );

  it.each([undefined, null, {}, { message: 42 }, new Error('  ')])('has nothing to pass on from %o', (error) => {
    expect(explainWalletError(error)).toEqual({ kind: 'failed' });
  });
});
