import type { Address } from 'viem';
import { NotSentError, beforeSending } from '../errors.ts';
import {
  EvmNetworkMismatchError,
  readVerifiedEvmChainId,
  switchOrAddEvmChain,
  type EvmAddChainParams,
} from './network.ts';
import type { Eip1193Provider } from './types.ts';
import { readAccounts } from './wallets.ts';

const INVALID_PARAMS = -32602;
const METHOD_NOT_FOUND = -32601;
const UNAUTHORIZED = 4100;
const USER_REJECTED = 4001;
const MISSING_ADDRESS_RE = /must provide an ethereum address/i;
const DECLINED_RE =
  /\buser (?:has )?(?:reject|den[iy]|declin|cancel)|(?:reject|deni|declin|cancel)\w* (?:by|from) (?:the )?user\b/i;

const UNPERMITTED_ACCOUNT_MESSAGE =
  'Your wallet did not permit this account on this network. Disconnect this site in your wallet settings and try again.';

interface RpcErrorLike {
  readonly code?: unknown;
  readonly message?: unknown;
  readonly cause?: unknown;
  readonly data?: { readonly originalError?: unknown };
}

function errorLayers(error: unknown): readonly RpcErrorLike[] {
  const layers: RpcErrorLike[] = [];
  let current: unknown = error;
  for (let depth = 0; depth <= 3 && typeof current === 'object' && current !== null; depth += 1) {
    const entry = current as RpcErrorLike;
    layers.push(entry);
    if (typeof entry.data?.originalError === 'object' && entry.data.originalError !== null) {
      layers.push(entry.data.originalError);
    }
    current = entry.cause;
  }
  return layers;
}

function isUserDecline(error: unknown): boolean {
  return errorLayers(error).some(
    (entry) =>
      entry.code === USER_REJECTED || (typeof entry.message === 'string' && DECLINED_RE.test(entry.message)),
  );
}

/**
 * MetaMask Mobile 8.18+ (`MetaMask/metamask-mobile#40127`) can permit a newly switched/added chain
 * with an empty account scope and reject requests pre-prompt with `-32602 "must provide an Ethereum address"`.
 */
export function isMissingChainAccountPermission(error: unknown): boolean {
  return errorLayers(error).some(
    (entry) =>
      entry.code === UNAUTHORIZED ||
      (entry.code === INVALID_PARAMS &&
        typeof entry.message === 'string' &&
        MISSING_ADDRESS_RE.test(entry.message)),
  );
}

function unpermittedAccountError(cause: unknown): NotSentError {
  return new NotSentError('no-account', UNPERMITTED_ACCOUNT_MESSAGE, { cause });
}

export function refreshAccountPermissions(provider: Eip1193Provider): Promise<readonly Address[]> {
  return beforeSending(async () => {
    const permission = [{ eth_accounts: {} }];
    try {
      await provider.request({ method: 'wallet_revokePermissions', params: permission });
    } catch (error: unknown) {
      if (isUserDecline(error)) throw error;
      try {
        await provider.request({ method: 'wallet_requestPermissions', params: permission });
      } catch (fallbackError: unknown) {
        if (isUserDecline(fallbackError)) throw fallbackError;
        if (!errorLayers(fallbackError).some((entry) => entry.code === METHOD_NOT_FOUND)) {
          throw fallbackError;
        }
      }
    }
    return readAccounts(provider, 'eth_requestAccounts');
  });
}

export interface ChainAccountPermissionRetryOptions {
  readonly chainId: number;
  readonly from: Address;
  readonly addChainParams?: EvmAddChainParams | undefined;
  readonly keepSameAccount?: boolean | undefined;
}

export async function withChainAccountPermissionRetry<T>(
  provider: Eip1193Provider,
  { chainId, from, addChainParams, keepSameAccount = false }: ChainAccountPermissionRetryOptions,
  run: (account: Address) => Promise<T>,
): Promise<T> {
  try {
    return await run(from);
  } catch (error: unknown) {
    if (!isMissingChainAccountPermission(error)) throw error;

    const accounts = await refreshAccountPermissions(provider);
    const nextFrom = accounts.includes(from)
      ? from
      : keepSameAccount
        ? undefined
        : accounts[0];
    if (nextFrom === undefined) throw unpermittedAccountError(error);

    await beforeSending(async () => {
      await switchOrAddEvmChain(provider, chainId, addChainParams);
      const actual = await readVerifiedEvmChainId(provider);
      if (actual !== chainId) throw new EvmNetworkMismatchError(chainId, actual);
    });

    try {
      return await run(nextFrom);
    } catch (retryError: unknown) {
      if (isMissingChainAccountPermission(retryError)) throw unpermittedAccountError(retryError);
      throw retryError;
    }
  }
}
