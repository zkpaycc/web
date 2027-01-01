import type { Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import recorded from '../../test/recorded-destinations.json' with { type: 'json' };
import type { Destination } from '../api/types.ts';
import { inviteWallet } from '../owner-actions/actions.ts';
import { signingText } from '../owner-actions/signing-text.ts';
import type { Session } from '../session/session.ts';
import { checkOwnerProof, type Reader } from './owner-proof.ts';

const ORIGIN = 'https://app.zkpay.cc';
const FAMILIES = ['eip155', 'solana', 'sui'] as const;
const CONTRACT_WALLET = `0x${'c0'.repeat(20)}`;

function ownerWith(family: (typeof FAMILIES)[number]): Reader & { destinations: Destination[] } {
  const { merchant, session, destinations } = recorded[family];
  return { merchant, session: session as Session, destinations };
}

function addedOnItsOwn({ destinations }: { destinations: Destination[] }): Destination {
  const added = destinations.find(({ signed_text: text }) => text.includes('zkpay: add a dest'));
  if (added === undefined) throw new Error('No recorded address was added on its own');
  return added;
}

const OWNER = ownerWith('eip155');
const ADDED = addedOnItsOwn(OWNER);
const TEXT = ADDED.signed_text;

function withText(text: string): Destination {
  return { ...ADDED, signed_text: text };
}

function withoutNetwork({ token, family, address, walletKey }: Session): Session {
  return { token, family, address, walletKey };
}

function staffOf({ merchant, session }: Reader): Reader {
  const account = { ...merchant, role: 'staff' as const, owner_wallet: `eip155:${CONTRACT_WALLET}` };
  return { merchant: account, session };
}

function answerFromNode(contractSays: Hex | undefined): void {
  vi.stubGlobal('fetch', (_: string, { body }: { body: string }) => {
    const { id, method } = JSON.parse(body) as { id: number; method: string };
    const result = method === 'eth_chainId' ? '0x2105' : contractSays;
    const reverted = { error: { code: 3, message: 'execution reverted' } };
    return Promise.resolve(
      Response.json({ jsonrpc: '2.0', id, ...(result === undefined ? reverted : { result }) }),
    );
  });
}

describe('checkOwnerProof', () => {
  beforeEach(() => {
    vi.stubGlobal('window', { location: { origin: ORIGIN } });
    answerFromNode(undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each(FAMILIES)('confirms every address that a %s owner signed for', async (family) => {
    const { destinations, ...owner } = ownerWith(family);

    const proofs = await Promise.all(destinations.map((row) => checkOwnerProof(row, owner)));

    expect(proofs).toEqual(destinations.map(() => ({ status: 'confirmed' })));
  });

  it('confirms after the merchant took another name', async () => {
    const merchant = { ...OWNER.merchant, display_name: 'New name' };

    expect(await checkOwnerProof(ADDED, { ...OWNER, merchant })).toEqual({ status: 'confirmed' });
  });

  it.each(FAMILIES)('refuses a %s signature over another text', async (family) => {
    const { destinations, ...owner } = ownerWith(family);
    const added = addedOnItsOwn({ destinations });
    const other = destinations.find((row) => row.owner_signature !== added.owner_signature);
    const signature = other?.owner_signature ?? '';

    expect(signature).not.toBe('');
    expect(await checkOwnerProof({ ...added, owner_signature: signature }, owner)).toMatchObject({
      status: 'refused',
      reason: expect.stringContaining('is not from the owner wallet') as string,
    });
  });

  it.each([
    ['another address', { ...ADDED, destination: OWNER.merchant.account }],
    ['an empty text', withText('')],
    ['another merchant', withText(TEXT.replace(OWNER.merchant.id, 'another-merchant'))],
    ['another site', withText(TEXT.replace(ORIGIN, 'https://app.example'))],
    ['another mode', withText(TEXT.replace('Mode: test', 'Mode: live'))],
    ['another network', withText(TEXT.replace('Base Sepolia (eip155:84532)', 'Base (eip155:8453)'))],
    ['a line more', withText(`${TEXT}\nRole: owner`)],
  ])('refuses %s', async (_, destination) => {
    expect(await checkOwnerProof(destination, OWNER)).toEqual({
      status: 'refused',
      reason: "The text that the owner signed doesn't name this EVM address.",
    });
  });

  it('says so when it does not know the family', async () => {
    expect(await checkOwnerProof({ ...ADDED, family: 'tvm' }, OWNER)).toMatchObject({
      status: 'unchecked',
    });
  });

  describe('for a wallet whose key signs here', () => {
    const wallet = privateKeyToAccount(`0x${'42'.repeat(32)}`);
    const owner: Reader = {
      merchant: { ...OWNER.merchant, owner_wallet: `eip155:${wallet.address}` },
      session: { ...OWNER.session, address: wallet.address },
    };

    async function rowSignedOver(text: string): Promise<Destination> {
      const signature = await wallet.signMessage({ message: text });
      return { ...withText(text), owner_signature: signature };
    }

    it('confirms the text that names the address', async () => {
      expect(await checkOwnerProof(await rowSignedOver(TEXT), owner)).toEqual({
        status: 'confirmed',
      });
    });

    it('refuses the text of another action that names the same address', async () => {
      const address = ADDED.destination.split(':').at(-1) ?? '';
      const invite = signingText(
        inviteWallet({ family: 'eip155', address }),
        { merchant: OWNER.merchant, origin: ORIGIN },
        { nonce: 'ab'.repeat(48), issuedAt: '2026-12-18T14:00:00Z' },
      );

      expect(invite).toContain(address);
      expect(await checkOwnerProof(await rowSignedOver(invite), owner)).toMatchObject({
        status: 'refused',
      });
    });

    it('takes the owner from the wallet that signed in, not from the account data', async () => {
      const another = { ...owner, session: OWNER.session };

      expect(await checkOwnerProof(await rowSignedOver(TEXT), another)).toMatchObject({
        status: 'refused',
      });
    });
  });

  describe('for staff', () => {
    const { merchant, destinations } = recorded.staff;
    const staff: Reader = { merchant, session: ownerWith('sui').session };

    it('says only that the owner on record signed', async () => {
      const proofs = await Promise.all(destinations.map((row) => checkOwnerProof(row, staff)));

      expect(proofs).toEqual(destinations.map(() => ({ status: 'signed_by_owner' })));
    });

    it('refuses what the owner on record did not sign', async () => {
      const row = addedOnItsOwn({ destinations });
      const wallet = privateKeyToAccount(`0x${'42'.repeat(32)}`);
      const signature = await wallet.signMessage({ message: row.signed_text });

      expect(await checkOwnerProof({ ...row, owner_signature: signature }, staff)).toMatchObject({
        status: 'refused',
      });
    });
  });

  describe('for a contract wallet', () => {
    const owner = { ...OWNER, session: { ...OWNER.session, address: CONTRACT_WALLET } };

    it.each([
      ['confirms what the contract accepts', '0x01', 'confirmed'],
      ['refuses what it does not accept', '0x00', 'refused'],
    ] as const)('%s', async (_, answer, status) => {
      answerFromNode(answer);

      expect(await checkOwnerProof(ADDED, owner)).toMatchObject({ status });
    });

    it('asks on the network that the owner signed from, when staff looks at it', async () => {
      answerFromNode('0x01');

      expect(await checkOwnerProof(ADDED, staffOf(OWNER))).toEqual({ status: 'signed_by_owner' });
    });

    it('says that nothing was checked when nobody knows the network of the wallet that is signed in', async () => {
      const reader = { ...owner, session: withoutNetwork(owner.session) };
      answerFromNode('0x01');

      expect(await checkOwnerProof(ADDED, reader)).toMatchObject({ status: 'unchecked' });
    });

    it('says that nothing was checked when no node answers', async () => {
      vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));

      expect(await checkOwnerProof(ADDED, owner)).toEqual({
        status: 'unchecked',
        reason: "The owner's signature for the EVM address could not be checked. Try again.",
      });
    });
  });
});
