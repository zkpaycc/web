import type { DecodedId, VerifiedAnchor } from '@zkpay/core';
import type { EvmExecutionMode } from '@zkpay/sdk/evm/pay';
import { getAddress, toHex, type Address, type Hex } from 'viem';
import { NotSentError, beforeSending, fieldOf, whileSending } from '../errors.ts';
import {
  EvmNetworkMismatchError,
  readVerifiedEvmChainId,
  switchOrAddEvmChain,
  type EvmAddChainParams,
} from './network.ts';
import type { Eip1193Provider } from './types.ts';
import { readAccounts } from './wallets.ts';

/** `undefined` when the wallet took a batch but doesn't say in which transaction it went out. */
export async function sendEvmAtomicOrPlainPayment(
  provider: Eip1193Provider,
  request: {
    readonly id: DecodedId;
    readonly anchor: VerifiedAnchor;
    readonly chainId: number;
    readonly from: Address;
    readonly amountAtomic: bigint;
    readonly priorDepositBalance?: bigint;
    readonly onExecutionMode?: (mode: EvmExecutionMode) => void;
    readonly onSubmitted?: () => void;
  },
  addChainParams?: EvmAddChainParams,
): Promise<Hex | undefined> {
  const { detectEvmAtomicCapability, planEvmPayment, sendEvmPayment } = await import(
    '@zkpay/sdk/evm/pay'
  );
  const plan = await beforeSending(async () => {
    await switchOrAddEvmChain(provider, request.chainId, addChainParams);
    await requireAccount(provider, getAddress(request.from));
    const actual = await readVerifiedEvmChainId(provider);
    if (actual !== request.chainId) throw new EvmNetworkMismatchError(request.chainId, actual);
    const atomicSupport = await detectEvmAtomicCapability(
      provider,
      getAddress(request.from),
      request.chainId,
    );
    return planEvmPayment({
      id: request.id,
      anchor: request.anchor,
      amount: request.amountAtomic,
      atomicSupport,
      priorDepositBalance: request.priorDepositBalance ?? 0n,
    });
  });
  request.onExecutionMode?.(plan.kind === 'plain-transfer' ? 'plain-transfer' : 'direct-settle');
  try {
    const { hash } = await whileSending(() =>
      sendEvmPayment({
        plan,
        from: getAddress(request.from),
        provider,
        ...(request.onSubmitted === undefined ? {} : { onSubmitted: request.onSubmitted }),
      }),
    );
    return hash;
  } catch (error: unknown) {
    if (fieldOf(error, 'code') !== 'PAYMENT_UNCONFIRMED') throw error;
    return undefined;
  }
}

export async function sendEvmSweepTx(
  provider: Eip1193Provider,
  {
    chainId,
    from,
    to,
    data,
  }: {
    readonly chainId: number;
    readonly from: Address;
    readonly to: Address;
    readonly data: Hex;
  },
  addChainParams?: EvmAddChainParams,
): Promise<Hex> {
  const transaction = await beforeSending(async () => {
    const built = { chainId: toHex(chainId), from: getAddress(from), to: getAddress(to), value: '0x0', data };
    await switchOrAddEvmChain(provider, chainId, addChainParams);
    await requireAccount(provider, built.from);
    const actual = await readVerifiedEvmChainId(provider);
    if (actual !== chainId) throw new EvmNetworkMismatchError(chainId, actual);
    return built;
  });
  const hash = await whileSending(() =>
    provider.request({ method: 'eth_sendTransaction', params: [transaction] }),
  );
  return hash as Hex;
}

async function requireAccount(provider: Eip1193Provider, address: Address): Promise<void> {
  for (const method of ['eth_accounts', 'eth_requestAccounts'] as const) {
    if ((await readAccounts(provider, method)).includes(address)) return;
  }
  throw new NotSentError('no-account', `Your wallet has not opened the account ${address}.`);
}
