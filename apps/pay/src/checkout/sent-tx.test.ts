// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { probeSentTransaction } from './sent-tx.ts';

describe('probeSentTransaction', () => {
  it('tells an included EVM transaction from one that failed and one that waits', async () => {
    const okFetch = vi.fn(() =>
      Promise.resolve(
        Response.json({ jsonrpc: '2.0', id: 1, result: { status: '0x1', blockNumber: '0x10' } }),
      ),
    );
    expect(
      await probeSentTransaction({
        caip2: 'eip155:84532',
        hash: '0xabc',
        rpcUrls: ['https://rpc.example'],
        fetchFn: okFetch,
        signal: new AbortController().signal,
      }),
    ).toEqual({ kind: 'included', blockNumber: '16' });

    const failFetch = vi.fn(() =>
      Promise.resolve(Response.json({ jsonrpc: '2.0', id: 1, result: { status: '0x0' } })),
    );
    expect(
      await probeSentTransaction({
        caip2: 'eip155:84532',
        hash: '0xdef',
        rpcUrls: ['https://rpc.example'],
        fetchFn: failFetch,
        signal: new AbortController().signal,
      }),
    ).toEqual({ kind: 'failed', isContractBusy: false });

    const pendingFetch = vi.fn(() =>
      Promise.resolve(Response.json({ jsonrpc: '2.0', id: 1, result: null })),
    );
    expect(
      await probeSentTransaction({
        caip2: 'eip155:84532',
        hash: '0x123',
        rpcUrls: ['https://rpc.example'],
        fetchFn: pendingFetch,
        signal: new AbortController().signal,
      }),
    ).toEqual({ kind: 'pending' });
  });

  it('tells a confirmed Solana transaction from one that failed', async () => {
    const okFetch = vi.fn(() =>
      Promise.resolve(
        Response.json({
          jsonrpc: '2.0',
          id: 1,
          result: { value: [{ err: null, confirmationStatus: 'confirmed' }] },
        }),
      ),
    );
    expect(
      await probeSentTransaction({
        caip2: 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1',
        hash: 'sig1',
        rpcUrls: ['https://sol.example'],
        fetchFn: okFetch,
        signal: new AbortController().signal,
      }),
    ).toEqual({ kind: 'included' });

    const errFetch = vi.fn(() =>
      Promise.resolve(
        Response.json({
          jsonrpc: '2.0',
          id: 1,
          result: { value: [{ err: { InstructionError: [0, 'Custom'] }, confirmationStatus: 'confirmed' }] },
        }),
      ),
    );
    expect(
      await probeSentTransaction({
        caip2: 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1',
        hash: 'sig2',
        rpcUrls: ['https://sol.example'],
        fetchFn: errFetch,
        signal: new AbortController().signal,
      }),
    ).toEqual({ kind: 'failed', isContractBusy: false });
  });

  it.each([
    ['too many payments wanted the contract at once', 'EXECUTION_CANCELED_DUE_TO_CONSENSUS_OBJECT_CONGESTION', true],
    ['the contract refused it', 'MOVE_ABORT', false],
  ])('knows that Sui did not run a payment because %s', async (_reason, kind, isContractBusy) => {
    const status = { success: false, error: { description: 'Not run', kind } };
    const fetchFn = vi.fn<typeof fetch>(() =>
      Promise.resolve(
        Response.json({ data: { transaction: { effects: { status: 'FAILURE', effectsJson: { status } } } } }),
      ),
    );

    expect(
      await probeSentTransaction({
        caip2: 'sui:testnet',
        hash: 'digest-busy',
        rpcUrls: ['https://sui.example/graphql'],
        fetchFn,
        signal: new AbortController().signal,
      }),
    ).toEqual({ kind: 'failed', isContractBusy });
    expect(fetchFn.mock.calls[0]?.[1]?.body).toContain('effectsJson');
  });

  it('knows an included or failed Sui transaction via GraphQL v2, and ignores GraphQL errors', async () => {
    const okFetch = vi.fn<typeof fetch>(() =>
      Promise.resolve(Response.json({ data: { transaction: { effects: { status: 'SUCCESS' } } } })),
    );
    expect(
      await probeSentTransaction({
        caip2: 'sui:testnet',
        hash: 'digest1',
        rpcUrls: ['https://sui.example/graphql'],
        fetchFn: okFetch,
        signal: new AbortController().signal,
      }),
    ).toEqual({ kind: 'included' });
    const sentBody = JSON.parse((okFetch.mock.calls[0]?.[1]?.body as string | undefined) ?? '{}') as {
      readonly query: string;
    };
    expect(sentBody.query).toContain('transaction(digest: $digest)');

    const failedFetch = vi.fn(() =>
      Promise.resolve(Response.json({ data: { transaction: { effects: { status: 'FAILURE' } } } })),
    );
    expect(
      await probeSentTransaction({
        caip2: 'sui:testnet',
        hash: 'digest-fail',
        rpcUrls: ['https://sui.example/graphql'],
        fetchFn: failedFetch,
        signal: new AbortController().signal,
      }),
    ).toEqual({ kind: 'failed', isContractBusy: false });

    const errorFetch = vi.fn(() =>
      Promise.resolve(Response.json({ errors: [{ message: 'schema error' }], data: null })),
    );
    expect(
      await probeSentTransaction({
        caip2: 'sui:testnet',
        hash: 'digest-err',
        rpcUrls: ['https://sui.example/graphql'],
        fetchFn: errorFetch,
        signal: new AbortController().signal,
      }),
    ).toEqual({ kind: 'pending' });

    const offlineFetch = vi.fn(() => Promise.reject(new TypeError('offline')));
    expect(
      await probeSentTransaction({
        caip2: 'sui:testnet',
        hash: 'digest2',
        rpcUrls: ['https://sui.example/graphql'],
        fetchFn: offlineFetch,
        signal: new AbortController().signal,
      }),
    ).toEqual({ kind: 'pending' });
  });
});
