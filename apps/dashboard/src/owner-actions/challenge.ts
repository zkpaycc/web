import type { ApiClient } from '../api/client.ts';
import type { OwnerAction } from './actions.ts';
import { issuedAtIn, signingText, type Signer } from './signing-text.ts';

export interface TextToSign {
  readonly text: string;
  readonly nonce: string;
}

/** The text of an owner action. It is made here, and has to be the same as the one from the API. */
export async function requestText(
  client: ApiClient,
  owner: Signer,
  { action, params, ...content }: OwnerAction,
): Promise<TextToSign> {
  const { nonce, text: offered } = await client.post('/v2/auth/actions', {
    body: { action, params },
  });
  const text = signingText(content, owner, { nonce, issuedAt: issuedAtIn(offered) });
  if (text !== offered) {
    throw new Error('The text to sign is not what you asked for. Nothing was signed.');
  }
  return { text, nonce };
}
