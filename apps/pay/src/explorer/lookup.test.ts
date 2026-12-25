import { mintId } from '@zkpay/sdk/mint';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildActiveSnapshot } from '../../test/chain-fixtures.ts';
import { readLookup } from './lookup.ts';

const EVM_ADDRESS = '0x9f3a6c1e5b7d2048aa61c3f09e4d7b12aa61c3f0';
const HASH_OR_SUI_ADDRESS = `0x${'ab'.repeat(32)}`;
const DIGEST_OR_SOLANA_ADDRESS = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';
const NEAR_ADDRESS = 'ab'.repeat(32);

describe('readLookup', () => {
  let id: string;
  beforeAll(async () => {
    const minted = await mintId(
      { network: 'eip155:8453', asset: 'eip155:8453/slip44:60', amount: '1' },
      { destination: '0x1111111111111111111111111111111111111111', snapshot: buildActiveSnapshot() },
    );
    ({ id } = minted);
  });

  it.each([
    ['an id', (text: string) => text],
    ['an id from a printed code', (text: string) => text.toUpperCase()],
    ['a payment link', (text: string) => `https://pay.zkpay.cc/p/${text}`],
    ['a link on a mirror', (text: string) => `https://mirror.example/ipfs/cid/#/p/${text}`],
    ['an id with spaces around it', (text: string) => `  ${text}\n`],
  ])('opens the record for %s', (_what, write) => {
    expect(readLookup(write(id))).toEqual({ kind: 'open', path: `/x/${id}` });
  });

  it.each([
    ['an EVM address', EVM_ADDRESS, `/x/addr/eip155/${EVM_ADDRESS}`],
    ['a NEAR address that has the shape of a hash', NEAR_ADDRESS, `/x/addr/near/${NEAR_ADDRESS}`],
    ['a NEAR name', 'merchant.near', '/x/addr/near/merchant.near'],
  ])('opens %s', (_what, text, path) => {
    expect(readLookup(text)).toEqual({ kind: 'open', path });
  });

  it('takes a text that can be a hash or an address for a transaction, and keeps the way to the address', () => {
    expect(readLookup(HASH_OR_SUI_ADDRESS)).toEqual({
      kind: 'transaction',
      hash: HASH_OR_SUI_ADDRESS,
      addressPath: `/x/addr/sui/${HASH_OR_SUI_ADDRESS}`,
      isRatherAnAddress: false,
    });
  });

  it('knows that a text which can be a Sui digest is more likely a Solana address', () => {
    expect(readLookup(DIGEST_OR_SOLANA_ADDRESS)).toEqual({
      kind: 'transaction',
      hash: DIGEST_OR_SOLANA_ADDRESS,
      addressPath: `/x/addr/solana/${DIGEST_OR_SOLANA_ADDRESS}`,
      isRatherAnAddress: true,
    });
  });

  it('names the address of a payment request that a wallet made', () => {
    expect(readLookup(`ethereum:${EVM_ADDRESS}@8453?value=1`)).toEqual({ kind: 'wallet_request', address: EVM_ADDRESS });
  });

  it.each([
    ['orderLink', 'an order link', 'https://pay.zkpay.cc/o/zkpay1abc'],
    ['orderLink', 'an order link on a mirror', 'https://mirror.example/#/o/zkpay1abc'],
    ['refOnly', 'a payment ref', '7W301-Z651K'],
    ['damaged', 'an id that lost characters', 'zkpay1damaged'],
    ['notRecognised', 'any other text', 'hello'],
  ])('refuses with the reason %s for %s', (reason, _what, text) => {
    expect(readLookup(text)).toEqual({ kind: 'refused', reason });
  });

  it('refuses an id that mixes upper and lower case', () => {
    const mixed = id.slice(0, 20) + id.slice(20).toUpperCase();
    expect(readLookup(mixed)).toEqual({ kind: 'refused', reason: 'mixedCase' });
  });

  it('refuses a text that is far too long for an id', () => {
    expect(readLookup('zkpay1 '.repeat(20_000))).toEqual({ kind: 'refused', reason: 'tooLong' });
  });

  it('finds nothing to look up in an empty field', () => {
    expect(readLookup('  \n')).toBeUndefined();
  });
});
