// @vitest-environment jsdom
import { isValidPersonalMessageSignature } from '@mysten/sui/verify';
import {
  address as solanaAddress,
  getBase64Encoder,
  getPublicKeyFromAddress,
  signatureBytes,
  verifySignature,
} from '@solana/kit';
import { recoverMessageAddress, type Hex } from 'viem';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  announceEvmWallet,
  EvmTestWallet,
  registerWallet,
  solanaTestWallet,
  suiTestWallet,
} from '../../test/wallets.ts';
import type { Session } from './session.ts';
import { signWithSessionWallet } from './sign-with-session.ts';

const TEXT = 'zkpay: add a destination';
const SEED = new Uint8Array(32).fill(7);

describe('signWithSessionWallet', () => {
  let wallet: EvmTestWallet;
  let session: Session;
  let removeWallet: () => void;

  beforeEach(() => {
    wallet = new EvmTestWallet(`0x${'11'.repeat(32)}`);
    removeWallet = announceEvmWallet(wallet);
    session = {
      token: 'token',
      family: 'eip155',
      address: wallet.address,
      walletKey: 'cc.zkpay.test',
    };
  });

  afterEach(() => {
    removeWallet();
  });

  it('signs with the EVM wallet that signed in', async () => {
    const signature = (await signWithSessionWallet(session, TEXT)) as Hex;

    expect(await recoverMessageAddress({ message: TEXT, signature })).toBe(wallet.address);
  });

  it('signs with the Solana wallet that signed in', async () => {
    const solana = await solanaTestWallet(SEED);
    const remove = registerWallet(solana);
    const address = solana.accounts[0]?.address ?? '';

    const signature = await signWithSessionWallet(
      { token: 'token', family: 'solana', address, walletKey: solana.name },
      TEXT,
    );

    remove();
    const isValid = await verifySignature(
      await getPublicKeyFromAddress(solanaAddress(address)),
      signatureBytes(getBase64Encoder().encode(signature)),
      new TextEncoder().encode(TEXT),
    );
    expect(isValid).toBe(true);
  });

  it('signs with the Sui wallet that signed in', async () => {
    const sui = suiTestWallet(SEED);
    const remove = registerWallet(sui);
    const address = sui.accounts[0]?.address ?? '';

    const signature = await signWithSessionWallet(
      { token: 'token', family: 'sui', address, walletKey: sui.name },
      TEXT,
    );

    remove();
    expect(
      await isValidPersonalMessageSignature(TEXT, signature, { address, offline: true }),
    ).toBe(true);
  });

  it('uses no other wallet when the one that signed in is gone', async () => {
    await expect(
      signWithSessionWallet({ ...session, walletKey: 'cc.zkpay.other' }, TEXT),
    ).rejects.toThrow("The wallet you signed in with isn't there.");
    expect(wallet.signed).toEqual([]);
  });

  it('signs nothing with another account of the wallet', async () => {
    const address = '0x90F79bf6EB2c4f870365E785982E1f101E93b906';

    await expect(signWithSessionWallet({ ...session, address }, TEXT)).rejects.toThrow(
      'Your wallet is on another account. Switch it to 0x90F7...b906.',
    );
    expect(wallet.signed).toEqual([]);
  });

  it('says that nothing changed when the person declines', async () => {
    wallet.isDeclining = true;

    await expect(signWithSessionWallet(session, TEXT)).rejects.toThrow(
      'You declined it in your wallet. Nothing was changed.',
    );
  });
});
