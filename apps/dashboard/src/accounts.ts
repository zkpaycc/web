/** Takes `eip155:8453:0xabc`, `eip155:0xabc` or a bare address. */
export function addressOf(account: string): string {
  return account.slice(account.lastIndexOf(':') + 1);
}

export function shortAddress(address: string): string {
  return address.length > 14 ? `${address.slice(0, 6)}...${address.slice(-4)}` : address;
}
