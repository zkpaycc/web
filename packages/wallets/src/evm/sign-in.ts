import { getAddress, type Address, type Hex } from 'viem';
import { createSiweMessage } from 'viem/siwe';
import { NotSentError, beforeSending } from '../errors.ts';
import { isMissingChainAccountPermission, refreshAccountPermissions } from './permissions.ts';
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
  const checksummed = getAddress(address);
  return beforeSending(async () => {
    try {
      return (await provider.request({ method: 'personal_sign', params: [message, checksummed] })) as Hex;
    } catch (error: unknown) {
      if (!isMissingChainAccountPermission(error)) throw error;
      const accounts = await refreshAccountPermissions(provider);
      if (!accounts.includes(checksummed)) {
        throw new NotSentError(
          'no-account',
          'Your wallet did not permit this account on this network. Disconnect this site in your wallet settings and try again.',
          { cause: error },
        );
      }
      try {
        return (await provider.request({ method: 'personal_sign', params: [message, checksummed] })) as Hex;
      } catch (retryError: unknown) {
        if (isMissingChainAccountPermission(retryError)) {
          throw new NotSentError(
            'no-account',
            'Your wallet did not permit this account on this network. Disconnect this site in your wallet settings and try again.',
            { cause: retryError },
          );
        }
        throw retryError;
      }
    }
  });
}
