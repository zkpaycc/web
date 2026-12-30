import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { API_TEXTS, MERCHANT } from '../../test/api-texts.ts';
import { ApiClient } from '../api/client.ts';
import { inviteWallet, setDestinations } from './actions.ts';
import { requestText } from './challenge.ts';

const ADDRESS = '0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65';
const ACTION = setDestinations({
  family: 'eip155',
  livemode: false,
  address: ADDRESS,
  targets: [{ network: 'eip155:84532', networkName: 'Base Sepolia', replacedAddress: null }],
});
const OWNER = { merchant: MERCHANT, origin: 'https://app.zkpay.cc' };
const NONCE = /^Nonce: (.*)$/m.exec(API_TEXTS.add)?.[1] ?? '';

describe('requestText', () => {
  const client = new ApiClient({ baseUrl: 'https://api.example', token: 'a-token' });
  const answer = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal('fetch', answer);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetAllMocks();
  });

  function offer(text: string, nonce = NONCE): void {
    const expiresAt = '2026-12-25T13:54:26Z';
    answer.mockResolvedValue(
      new Response(JSON.stringify({ text, nonce, expires_at: expiresAt }), { status: 200 }),
    );
  }

  it('gives the text to sign when the API wrote the same one', async () => {
    offer(API_TEXTS.add);

    expect(await requestText(client, OWNER, ACTION)).toEqual({ text: API_TEXTS.add, nonce: NONCE });
    expect(JSON.parse(answer.mock.lastCall?.[1]?.body as string)).toEqual({
      action: 'destination.set',
      params: { networks: ['eip155:84532'], destination: ADDRESS },
    });
  });

  it.each([
    ['another address', API_TEXTS.add.replace(ADDRESS, '0x90F79bf6EB2c4f870365E785982E1f101E93b906')],
    ['the text of another action', API_TEXTS.invite],
    ['another merchant', API_TEXTS.add.replace(MERCHANT.id, 'another-merchant')],
    ['another site', API_TEXTS.add.replace('app.zkpay.cc', 'app.example')],
    ['a line more', API_TEXTS.add.replace('\nNonce', '\nRole: owner\nNonce')],
    ['a line at the end', `${API_TEXTS.add}\n`],
    ['a line less', API_TEXTS.add.replace(/\nApplies to: .*/, '')],
    ['no time', API_TEXTS.add.replace(/\nIssued At: .*/, '')],
    ['a time that is not one', API_TEXTS.add.replace(/Issued At: .*/, 'Issued At: today')],
    ['nothing', ''],
  ])('refuses to go on when the API wrote %s', async (_, text) => {
    offer(text);

    await expect(requestText(client, OWNER, ACTION)).rejects.toThrow('Nothing was signed');
  });

  it('refuses a nonce that is not the one in the text, or that hides more text', async () => {
    offer(API_TEXTS.add, 'ab'.repeat(48));
    await expect(requestText(client, OWNER, ACTION)).rejects.toThrow('Nothing was signed');

    const longer = `${NONCE} for the owner role`;
    offer(API_TEXTS.add.replace(NONCE, longer), longer);
    await expect(requestText(client, OWNER, ACTION)).rejects.toThrow('Nothing was signed');
  });

  it('refuses when the API answers about another request', async () => {
    offer(API_TEXTS.add);

    await expect(
      requestText(client, OWNER, inviteWallet({ family: 'eip155', address: ADDRESS })),
    ).rejects.toThrow('Nothing was signed');
  });
});
