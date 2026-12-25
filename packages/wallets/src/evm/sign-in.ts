import { getAddress, type Address, type Hex } from 'viem';
import { createSiweMessage } from 'viem/siwe';
import type { Eip1193Provider } from './types.ts';

export function buildEvmSiweMessage(params: {
  readonly domain: string;
  readonly address: Address;
  readonly uri: string;
  readonly chainId: number;
  readonly nonce: string;
  readonly scheme?: string;
  readonly issuedAt?: Date;
  readonly statement?: string;
}): string {
  const scheme =
    params.scheme ??
    (() => {
      try {
        return new URL(params.uri).protocol.replace(/:$/, '');
      } catch {
        return 'https';
      }
    })();
  return createSiweMessage({
    address: getAddress(params.address),
    chainId: params.chainId,
    domain: params.domain,
    nonce: params.nonce,
    scheme,
    uri: params.uri,
    version: '1',
    issuedAt: params.issuedAt ?? new Date(),
    ...(params.statement !== undefined ? { statement: params.statement } : {}),
  });
}

export async function signEvmPersonalMessage(
  provider: Eip1193Provider,
  address: Address,
  message: string,
): Promise<Hex> {
  return (await provider.request({
    method: 'personal_sign',
    params: [message, getAddress(address)],
  })) as Hex;
}
