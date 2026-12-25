export function buildCaip122Message(params: {
  readonly domain: string;
  readonly address: string;
  readonly uri: string;
  readonly chainId: string;
  readonly nonce: string;
  readonly issuedAt?: Date;
  readonly statement?: string;
}): string {
  const issuedAtIso = (params.issuedAt ?? new Date()).toISOString();
  const lines = [`${params.domain} wants you to sign in with your account:`, params.address, ''];
  if (params.statement !== undefined && params.statement.length > 0) {
    lines.push(params.statement, '');
  }
  lines.push(
    `URI: ${params.uri}`,
    'Version: 1',
    `Chain ID: ${params.chainId}`,
    `Nonce: ${params.nonce}`,
    `Issued At: ${issuedAtIso}`,
  );
  return lines.join('\n');
}
