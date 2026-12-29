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
    ).toEqual({ kind: 'failed' });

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
    ).toEqual({ kind: 'failed' });
  });

  it('knows an included Sui transaction, and calls it pending when no node answers', async () => {
    const okFetch = vi.fn(() =>
      Promise.resolve(Response.json({ data: { transactionBlock: { effects: { status: 'SUCCESS' } } } })),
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

    const failFetch = vi.fn(() => Promise.reject(new TypeError('offline')));
    expect(
      await probeSentTransaction({
        caip2: 'sui:testnet',
        hash: 'digest2',
        rpcUrls: ['https://sui.example/graphql'],
        fetchFn: failFetch,
        signal: new AbortController().signal,
      }),
    ).toEqual({ kind: 'pending' });
  });
});
