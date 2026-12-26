// @vitest-environment jsdom
import { NETWORKS } from '@zkpay/registry';
import { getPublicRpcs } from '@zkpay/registry/public-rpcs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { API_URL } from '../../test/fake-api.ts';
import { REGISTRY } from '../../test/payments.ts';
import { registryWith, registryWithOpen } from '../../test/registries.ts';
import {
  announceEvmWallet,
  EvmTestWallet,
  registerWallet,
  solanaTestWallet,
  suiTestWallet,
} from '../../test/wallets.ts';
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

  const start = (family: Family, registry = REGISTRY): Promise<Session> =>
    signIn(new ApiClient({ baseUrl: API_URL }), walletOf(family), registry);

  describe('with an EVM wallet', () => {
    const onlyBaseSepolia = registryWithOpen(NETWORKS.BASE_SEPOLIA);
    let wallet: EvmTestWallet;

    beforeEach(() => {
      wallet = new EvmTestWallet(`0x${'11'.repeat(32)}`);
      removeWallet = announceEvmWallet(wallet);
      answerInOrder({ nonce: NONCE, expires_at: '2026-12-20T10:05:00Z' }, { token: 'a-token' });
    });

    it('signs on the network that the wallet is on when it is open', async () => {
      wallet.chainId = 97;

      expect(await start('eip155')).toEqual({
        token: 'a-token',
        family: 'eip155',
        address: wallet.address,
        chainId: 97,
        walletKey: 'cc.zkpay.test',
      });
      expect(wallet.signed).toEqual([expect.stringContaining('\nChain ID: 97\n')]);
      expect(sentProof()).toMatchObject({ family: 'eip155', message: wallet.signed[0] });
    });

    it.each([
      ['Base', registryWithOpen(NETWORKS.SEPOLIA, NETWORKS.BASE_SEPOLIA, NETWORKS.BASE), 8453],
      ['Base Sepolia', registryWithOpen(NETWORKS.SEPOLIA, NETWORKS.BASE_SEPOLIA), 84532],
      ['the only one that is open', registryWithOpen(NETWORKS.SEPOLIA), 11155111],
    ])('moves the wallet to %s before it signs when its network is not open', async (_, registry, chainId) => {
      wallet.chainId = 1;

      expect(await start('eip155', registry)).toMatchObject({ chainId });
      expect(wallet.chainId).toBe(chainId);
      expect(wallet.signed).toEqual([expect.stringContaining(`\nChain ID: ${String(chainId)}\n`)]);
    });

    it('adds the open network to a wallet that has never heard of it', async () => {
      wallet.chainId = 1;
      wallet.knownChains = [1];

      expect(await start('eip155', onlyBaseSepolia)).toMatchObject({ chainId: 84532 });
      expect(wallet.added).toEqual([
        {
          chainId: '0x14a34',
          chainName: 'Base Sepolia',
          nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
          rpcUrls: getPublicRpcs(NETWORKS.BASE_SEPOLIA),
          blockExplorerUrls: ['https://sepolia.basescan.org'],
        },
      ]);
    });

    it('stays on a network that is closed only for new payments', async () => {
      const registry = registryWith({ [NETWORKS.BSC]: 'issuance-closed', [NETWORKS.BASE]: 'active' });
      wallet.chainId = 56;

      expect(await start('eip155', registry)).toMatchObject({ chainId: 56 });
      expect(wallet.chainId).toBe(56);
    });

    it.each([
      ['another one', { [NETWORKS.SEPOLIA]: 'active' }, 11155111],
      ['no other', {}, 8453],
    ])('moves the wallet to a network that is closed for new payments when %s is open', async (_, open, chainId) => {
      const registry = registryWith({ [NETWORKS.BASE]: 'issuance-closed', ...open });
      wallet.chainId = 1;

      expect(await start('eip155', registry)).toMatchObject({ chainId });
    });

    it('signs with the account that is chosen when the wallet has moved', async () => {
      const before = wallet.address;
      wallet.chainId = 1;
      wallet.onSwitched = () => {
        wallet.chooseAccount(`0x${'22'.repeat(32)}`);
      };

      const { address } = await start('eip155', onlyBaseSepolia);

      expect(address).toBe(wallet.address);
      expect(address).not.toBe(before);
      expect(wallet.signed).toEqual([expect.stringContaining(`\n${address}\n`)]);
    });

    it.each([
      ['the merchant declines the switch', { isDeclining: true }, 'User rejected the request.'],
      [
        'the wallet leaves the switch to the merchant',
        { isStayingOnNetwork: true },
        'Switch your wallet to Base Sepolia and try again.',
      ],
    ])('asks for no nonce and no signature when %s', async (_, behavior, message) => {
      Object.assign(wallet, { chainId: 1, ...behavior });

      await expect(start('eip155', onlyBaseSepolia)).rejects.toThrow(message);
      expect(answer).not.toHaveBeenCalled();
      expect(wallet.signed).toEqual([]);
    });

    it('does not even open the wallet while no EVM network is open', async () => {
      const asked = vi.spyOn(wallet, 'request');

      await expect(start('eip155', registryWithOpen(NETWORKS.SOLANA_DEVNET))).rejects.toThrow(
        'No EVM network is open for sign-in. Use a Solana or Sui wallet.',
      );
      expect(asked).not.toHaveBeenCalled();
    });
  });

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
