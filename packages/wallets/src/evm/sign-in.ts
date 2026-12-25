import { getAddress, type Address, type Hex } from 'viem';
import { createSiweMessage } from 'viem/siwe';
import { beforeSending } from '../errors.ts';
import type { Eip1193Provider } from './types.ts';

export function buildEvmSiweMessage(params: {
  readonly domain: string;
  readonly address: Address;
  readonly uri: string;
  readonly chainId: number;
  readonly nonce: string;
  readonly issuedAt?: Date;
  readonly statement?: string;
}): string {
  return createSiweMessage({
    address: getAddress(params.address),
    chainId: params.chainId,
    domain: params.domain,
    nonce: params.nonce,
    scheme: new URL(params.uri).protocol.slice(0, -1),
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
  const signature = await beforeSending(() =>
    provider.request({ method: 'personal_sign', params: [message, getAddress(address)] }),
  );
  return signature as Hex;
}
