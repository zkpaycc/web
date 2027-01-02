import { parseCaip10 } from '@zkpay/core';

/** Takes `eip155:8453:0xabc`, `tvm:-239:0:abc`, `eip155:0xabc` or a bare address. */
export function addressOf(account: string): string {
  return (
    parseCaip10(account)?.address ??
    (account.includes(':') ? account.slice(account.indexOf(':') + 1) : account)
  );
}

export function shortAddress(address: string): string {
  return address.length > 14 ? `${address.slice(0, 6)}...${address.slice(-4)}` : address;
}
