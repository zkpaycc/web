const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const BASE58_LOOKUP: ReadonlyMap<string, number> = new Map(
  Array.from(BASE58_ALPHABET, (ch, idx) => [ch, idx]),
);

export function encodeBase58(bytes: Uint8Array): string {
  if (bytes.length === 0) return '';
  let leadingZeros = 0;
  while (leadingZeros < bytes.length && bytes[leadingZeros] === 0) {
    leadingZeros += 1;
  }
  const digits: number[] = [];
  for (let idx = leadingZeros; idx < bytes.length; idx += 1) {
    let carry = bytes[idx] ?? 0;
    for (let j = 0; j < digits.length; j += 1) {
      const val = (digits[j] ?? 0) * 256 + carry;
      digits[j] = val % 58;
      carry = Math.floor(val / 58);
    }
    while (carry > 0) {
      digits.push(carry % 58);
      carry = Math.floor(carry / 58);
    }
  }
  let out = '1'.repeat(leadingZeros);
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    out += BASE58_ALPHABET[digits[i] ?? 0] ?? '';
  }
  return out;
}

export function decodeBase58(encoded: string): Uint8Array {
  if (encoded.length === 0) return new Uint8Array(0);
  let leadingZeros = 0;
  while (leadingZeros < encoded.length && encoded[leadingZeros] === '1') {
    leadingZeros += 1;
  }
  const bytes: number[] = [];
  for (let idx = leadingZeros; idx < encoded.length; idx += 1) {
    const ch = encoded[idx] ?? '';
    const val = BASE58_LOOKUP.get(ch);
    if (val === undefined) {
      throw new RangeError(`Invalid base58 character "${ch}"`);
    }
    let carry = val;
    for (let j = 0; j < bytes.length; j += 1) {
      const acc = (bytes[j] ?? 0) * 58 + carry;
      bytes[j] = acc & 0xff;
      carry = acc >> 8;
    }
    while (carry > 0) {
      bytes.push(carry & 0xff);
      carry >>= 8;
    }
  }
  const out = new Uint8Array(leadingZeros + bytes.length);
  for (let i = 0; i < bytes.length; i += 1) {
    out[leadingZeros + i] = bytes[bytes.length - 1 - i] ?? 0;
  }
  return out;
}
