import type { Merchant } from '../api/types.ts';

/** What one owner action adds to the text that the owner wallet signs. */
export interface ActionText {
  readonly title: string;
  readonly lines: readonly string[];
}

export interface Signer {
  readonly merchant: Pick<Merchant, 'id' | 'display_name'>;
  readonly origin: string;
}

/** The part of the text that the API chooses. */
export interface Challenge {
  readonly nonce: string;
  readonly issuedAt: string;
}

const NONCE = /^[0-9a-f]{32,128}$/;
const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const BREAKS_OR_TURNS_A_LINE = /[\p{Cc}\p{Zl}\p{Zp}\p{Cs}\p{Bidi_Control}]/u;

export function signingText(
  { title, lines }: ActionText,
  { merchant, origin }: Signer,
  { nonce, issuedAt }: Challenge,
): string {
  const text = [
    `zkpay: ${title}`,
    '',
    `Merchant: ${merchant.display_name ?? 'Merchant'} (${merchant.id})`,
    `Origin: ${origin}`,
    ...lines,
    `Nonce: ${nonce}`,
    `Issued At: ${issuedAt}`,
  ];
  if (
    !NONCE.test(nonce) ||
    !TIME.test(issuedAt) ||
    text.some((line) => BREAKS_OR_TURNS_A_LINE.test(line))
  ) {
    throw new Error('A value in the text to sign is not right. Nothing was signed.');
  }
  return text.join('\n');
}

export function issuedAtIn(text: string): string {
  return /^Issued At: (.*)$/m.exec(text)?.[1] ?? '';
}
