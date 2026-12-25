import type { ReceivedInvite } from '../api/types.ts';
import { FAMILY_IDS, readAddress } from '../families.ts';
import { issuedAtIn, signingText } from '../owner-actions/signing-text.ts';
import type { Session } from './session.ts';

/** What an invited wallet signs. It is made here, and has to be the same as the one from the API. */
export function inviteText(
  { merchant, text: offered }: ReceivedInvite,
  { address, family }: Pick<Session, 'address' | 'family'>,
): string {
  const text = signingText(
    {
      title: 'join merchant',
      lines: [
        `Wallet: ${address} (${family})`,
        'Role: staff',
        `Invited by: ${ownerIn(offered)}`,
      ],
    },
    { merchant, origin: window.location.origin },
    { nonce: /^Nonce: (.*)$/m.exec(offered)?.[1] ?? '', issuedAt: issuedAtIn(offered) },
  );
  if (text !== offered) {
    throw new Error('The text of this invite is not right. Ask the owner for a new one.');
  }
  return text;
}

function ownerIn(text: string): string {
  const owner = /^Invited by: (.*)$/m.exec(text)?.[1] ?? '';
  const isAddress = FAMILY_IDS.some((family) => {
    try {
      return readAddress(family, owner) === owner;
    } catch {
      // Not an address of this family. Another one may still know it.
      return false;
    }
  });
  if (!isAddress) throw new Error('This invite does not say who sent it.');
  return owner;
}
