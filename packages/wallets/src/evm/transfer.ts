import type { DecodedId, VerifiedAnchor } from '@zkpay/core';
import type { EvmExecutionMode } from '@zkpay/sdk/evm/pay';
import { encodeFunctionData, getAddress, toHex, type Address, type Hex } from 'viem';
import { NotSentError, beforeSending, fieldOf, whileSending } from '../errors.ts';
import {
  EvmNetworkMismatchError,
  readVerifiedEvmChainId,
  switchOrAddEvmChain,
  type EvmAddChainParams,
} from './network.ts';
import type { Eip1193Provider } from './types.ts';
import { readAccounts } from './wallets.ts';

const ERC20_TRANSFER_ONLY_ABI = [
  {
    type: 'function',
    name: 'transfer',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'to', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    outputs: [{ name: '', type: 'bool' }],
  },
] as const;

export interface EvmPayerTransferRequest {
  readonly chainId: number;
  readonly from: Address;
  readonly depositAddress: Address;
  readonly amountAtomic: bigint;
  readonly tokenAddress: Address | null;
}

export interface BuiltEvmTransferTx {
  readonly from: Address;
  readonly to: Address;
  readonly value: Hex;
  readonly data: Hex;
}

export function buildEvmPayerTransferTx({
  from,
  depositAddress,
  amountAtomic,
  tokenAddress,
}: EvmPayerTransferRequest): BuiltEvmTransferTx {
  if (amountAtomic <= 0n) {
    throw new RangeError('Transfer amount must be positive');
  }
  const deposit = getAddress(depositAddress);
  if (tokenAddress === null) {
    return { from: getAddress(from), to: deposit, value: toHex(amountAtomic), data: '0x' };
  }
  const data = encodeFunctionData({
    abi: ERC20_TRANSFER_ONLY_ABI,
    functionName: 'transfer',
    args: [deposit, amountAtomic],
  });
  return { from: getAddress(from), to: getAddress(tokenAddress), value: '0x0', data };
}

export function sendEvmPayerTransfer(
  provider: Eip1193Provider,
  request: EvmPayerTransferRequest,
  addChainParams?: EvmAddChainParams,
): Promise<Hex> {
  return send(provider, request.chainId, () => buildEvmPayerTransferTx(request), addChainParams);
}

export interface SentEvmTransfer {
  /** Missing when the wallet took a batch but doesn't say in which transaction it went out. */
  readonly hash: Hex | undefined;
  readonly executionMode: EvmExecutionMode;
}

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
): Promise<SentEvmTransfer> {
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
    const sent = await whileSending(() =>
      sendEvmPayment({
        plan,
        from: getAddress(request.from),
        provider,
        ...(request.onSubmitted === undefined ? {} : { onSubmitted: request.onSubmitted }),
      }),
    );
    return {
      hash: sent.hash,
      executionMode: sent.kind === 'plain-transfer' ? 'plain-transfer' : 'direct-settle',
    };
  } catch (error: unknown) {
    if (fieldOf(error, 'code') !== 'PAYMENT_UNCONFIRMED') throw error;
    return { hash: undefined, executionMode: 'direct-settle' };
  }
}

export function sendEvmSweepTx(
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
  const build = (): BuiltEvmTransferTx => ({
    from: getAddress(from),
    to: getAddress(to),
    value: '0x0',
    data,
  });
  return send(provider, chainId, build, addChainParams);
}

async function send(
  provider: Eip1193Provider,
  chainId: number,
  build: () => BuiltEvmTransferTx,
  addChainParams: EvmAddChainParams | undefined,
): Promise<Hex> {
  const transaction = await beforeSending(async () => {
    const built = build();
    await switchOrAddEvmChain(provider, chainId, addChainParams);
    await requireAccount(provider, built.from);
    const actual = await readVerifiedEvmChainId(provider);
    if (actual !== chainId) throw new EvmNetworkMismatchError(chainId, actual);
    return built;
  });
  const hash = await whileSending(() =>
    provider.request({
      method: 'eth_sendTransaction',
      params: [{ chainId: toHex(chainId), ...transaction }],
    }),
  );
  return hash as Hex;
}

async function requireAccount(provider: Eip1193Provider, address: Address): Promise<void> {
  for (const method of ['eth_accounts', 'eth_requestAccounts'] as const) {
    if ((await readAccounts(provider, method)).includes(address)) return;
  }
  throw new NotSentError('no-account', `Your wallet has not opened the account ${address}.`);
}
