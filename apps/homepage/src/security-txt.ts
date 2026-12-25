const DAY_MS = 86_400_000;

/** RFC 9116 wants the file to go out of date within a year, unless somebody still looks after it. */
export function renderSecurityTxt(builtAt: Date): string {
  const expires = new Date(builtAt.getTime() + 330 * DAY_MS);
  return [
    'Contact: mailto:support@zkpay.cc',
    `Expires: ${expires.toISOString()}`,
    'Preferred-Languages: en',
    'Canonical: https://zkpay.cc/.well-known/security.txt',
    'Policy: https://zkpay.cc/security',
    '',
  ].join('\n');
}
