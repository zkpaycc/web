// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { API_URL } from '../../test/fake-api.ts';
import { REGISTRY } from '../../test/payments.ts';
import { registerWallet, solanaTestWallet, suiTestWallet } from '../../test/wallets.ts';
import { ApiClient } from '../api/client.ts';
import type { Family } from '../families.ts';
import { findWallets, type Wallet } from '../wallets.ts';
import type { Session } from './session.ts';
import { signIn } from './sign-in.ts';

const SEED = new Uint8Array(32).fill(7);
const NONCE = 'c1'.repeat(24);
const NOT_RIGHT = 'zkpay sent a sign-in text that is not right. Nothing was signed.';

function textFor(name: string, address: string, chain: string): string {
  return [
    `localhost:3000 wants you to sign in with your ${name} account:`,
    address,
    '',
    'Sign in to zkpay.',
    '',
    'URI: http://localhost:3000',
    'Version: 1',
    `Chain ID: ${chain}`,
    `Nonce: ${NONCE}`,
    'Issued At: 2026-12-20T10:00:00Z',
  ].join('\n');
}

describe('signIn', () => {
  const answer = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
  let removeWallet: () => void;

  beforeEach(() => {
    vi.stubGlobal('fetch', answer);
  });

  afterEach(() => {
    removeWallet();
    vi.unstubAllGlobals();
    vi.resetAllMocks();
  });

  function answerInOrder(...bodies: readonly unknown[]): void {
    for (const body of bodies) {
      answer.mockResolvedValueOnce(new Response(JSON.stringify(body), { status: 200 }));
    }
  }

  function walletOf(family: Family): Wallet {
    const [wallet] = findWallets(family);
    if (wallet === undefined) throw new Error(`There is no ${family} wallet`);
    return wallet;
  }

  const sentProof = (): unknown => JSON.parse(answer.mock.lastCall?.[1].body as string);

  const start = (family: Family): Promise<Session> =>
    signIn(new ApiClient({ baseUrl: API_URL }), walletOf(family), REGISTRY);

  it('signs in with a Solana wallet, with a text that was made here', async () => {
    const wallet = await solanaTestWallet(SEED);
    removeWallet = registerWallet(wallet);
    const address = wallet.accounts[0]?.address ?? '';
    answerInOrder(
      {
        nonce: NONCE,
        expires_at: '2026-12-20T10:05:00Z',
        input: { chainId: 'mainnet', issuedAt: '2026-12-20T10:00:00Z' },
      },
      { token: 'a-token' },
    );

    const session = await start('solana');

    expect(session).toEqual({ token: 'a-token', family: 'solana', address, walletKey: wallet.name });
    expect(answer.mock.calls[0]?.[0]).toBe(
      `${API_URL}/v2/auth/nonce?family=solana&address=${address}`,
    );
    expect(sentProof()).toEqual({
      family: 'solana',
      nonce: NONCE,
      signed_message: btoa(textFor('Solana', address, 'mainnet')),
      signature: expect.stringMatching(/^[A-Za-z0-9+/]{86}==$/) as string,
    });
  });

  it('signs in with a Sui wallet when the offered text is the one made here', async () => {
    const wallet = suiTestWallet(SEED);
    removeWallet = registerWallet(wallet);
    const address = wallet.accounts[0]?.address ?? '';
    answerInOrder(
      { nonce: NONCE, expires_at: '2026-12-20T10:05:00Z', text: textFor('Sui', address, 'mainnet') },
      { token: 'a-token' },
    );

    const session = await start('sui');

    expect(session).toEqual({ token: 'a-token', family: 'sui', address, walletKey: wallet.name });
    expect(sentProof()).toMatchObject({ family: 'sui', nonce: NONCE });
  });

  it.each([
    ['another site', 'localhost:3000 wants', 'shop.example wants'],
    ['another purpose', 'Sign in to zkpay.', 'zkpay: change your destination'],
    ['another nonce', `Nonce: ${NONCE}`, `Nonce: ${'d2'.repeat(24)}`],
    ['a line more', 'Version: 1', 'Version: 1\nRequest ID: 7'],
    ['no time', 'Issued At: 2026-12-20T10:00:00Z', 'Issued At: today'],
  ])('signs nothing when the text for a Sui wallet has %s', async (_, from, to) => {
    const wallet = suiTestWallet(SEED);
    removeWallet = registerWallet(wallet);
    const text = textFor('Sui', wallet.accounts[0]?.address ?? '', 'mainnet').replace(from, to);
    answerInOrder({ nonce: NONCE, expires_at: '2026-12-20T10:05:00Z', text });

    await expect(start('sui')).rejects.toThrow(NOT_RIGHT);
    expect(answer).toHaveBeenCalledTimes(1);
  });

  it('signs nothing when a value for a Solana wallet hides more text', async () => {
    removeWallet = registerWallet(await solanaTestWallet(SEED));
    answerInOrder({
      nonce: NONCE,
      expires_at: '2026-12-20T10:05:00Z',
      input: { chainId: 'mainnet\nResources: x', issuedAt: '2026-12-20T10:00:00Z' },
    });

    await expect(start('solana')).rejects.toThrow(NOT_RIGHT);
    expect(answer).toHaveBeenCalledTimes(1);
  });
});
