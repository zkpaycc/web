import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReceivedInvite } from '../api/types.ts';
import { inviteText } from './invite-text.ts';

const INVITED = '0x6c889013fb165a3a991a62d706af2435d3145a2655347074db6fc94b0eb97ad3';
const OWNER = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266';

/** As the API's own code answered it. */
const INVITE: ReceivedInvite = {
  id: '0Yrl5DoNBOMmRE5WRnjzIA',
  merchant: { id: 'c5621c6a-3515-4799-b59c-1b040110fc6f', display_name: 'New name' },
  role: 'staff',
  text: [
    'zkpay: join merchant',
    '',
    'Merchant: New name (c5621c6a-3515-4799-b59c-1b040110fc6f)',
    'Origin: https://app.zkpay.cc',
    `Wallet: ${INVITED} (sui)`,
    'Role: staff',
    `Invited by: ${OWNER}`,
    'Nonce: 864a2dd16f6ce15bb04ce096ea219b3ba1c34bbb908efe5b23a43eca66205b570b4617dfe2fe98f3dff3a1c8b258b6be',
    'Issued At: 2026-12-25T13:49:26Z',
  ].join('\n'),
  expires_at: '2026-12-26T13:49:26.903Z',
};

const NOT_RIGHT = 'The text of this invite is not right. Ask the owner for a new one.';
const NO_SENDER = 'This invite does not say who sent it.';

describe('inviteText', () => {
  const reader = { family: 'sui', address: INVITED } as const;

  beforeEach(() => {
    vi.stubGlobal('window', { location: { origin: 'https://app.zkpay.cc' } });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('gives the text to sign when the API wrote the same one', () => {
    expect(inviteText(INVITE, reader)).toBe(INVITE.text);
  });

  it.each([
    ['another action', 'join merchant', 'change your destination', NOT_RIGHT],
    ['another role', 'Role: staff', 'Role: owner', NOT_RIGHT],
    ['another account', 'Merchant: New name', 'Merchant: Other name', NOT_RIGHT],
    ['another site', 'https://app.zkpay.cc', 'https://app.example', NOT_RIGHT],
    ['a line more', 'Role: staff', 'Role: staff\nNetwork family: eip155', NOT_RIGHT],
    ['a sender without an address', OWNER, 'the owner', NO_SENDER],
    ['more behind the sender', OWNER, `${OWNER} and others`, NO_SENDER],
  ])('refuses a text with %s', (_, from, to, message) => {
    const invite = { ...INVITE, text: INVITE.text.replace(from, to) };

    expect(() => inviteText(invite, reader)).toThrow(message);
  });

  it('refuses an invite for another wallet', () => {
    expect(() => inviteText(INVITE, { ...reader, address: `0x${'ab'.repeat(32)}` })).toThrow(
      NOT_RIGHT,
    );
  });
});
