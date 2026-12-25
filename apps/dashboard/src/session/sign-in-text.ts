interface SignInValues {
  readonly chainId: string;
  readonly nonce: string;
  readonly issuedAt: string;
}

const CHAIN_NAME = /^[a-z]+$/;
const NONCE = /^[0-9a-zA-Z]{8,128}$/;
const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;

/** What a Solana or Sui wallet signs to sign in. Only the last three values come from the API. */
export function signInText(
  familyName: 'Solana' | 'Sui',
  address: string,
  { chainId, nonce, issuedAt }: SignInValues,
): string {
  if (!CHAIN_NAME.test(chainId) || !NONCE.test(nonce) || !TIME.test(issuedAt)) {
    throw new Error('zkpay sent a sign-in text that is not right. Nothing was signed.');
  }
  return [
    `${window.location.host} wants you to sign in with your ${familyName} account:`,
    address,
    '',
    'Sign in to zkpay.',
    '',
    `URI: ${window.location.origin}`,
    'Version: 1',
    `Chain ID: ${chainId}`,
    `Nonce: ${nonce}`,
    `Issued At: ${issuedAt}`,
  ].join('\n');
}

export function valuesIn(text: string): SignInValues {
  const valueOf = (label: string): string =>
    new RegExp(`^${label}: (.*)$`, 'm').exec(text)?.[1] ?? '';
  return {
    chainId: valueOf('Chain ID'),
    nonce: valueOf('Nonce'),
    issuedAt: valueOf('Issued At'),
  };
}
