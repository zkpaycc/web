import { encodeFunctionData, getAddress, toHex, type Address, type Hex } from 'viem';
import {
  EvmNetworkMismatchError,
  readVerifiedEvmChainId,
  switchOrAddEvmChain,
  type EvmAddChainParams,
} from './network.ts';
import type { Eip1193Provider } from './types.ts';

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

export const ERC20_TRANSFER_SELECTOR = '0xa9059cbb' as const;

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

export function buildEvmPayerTransferTx(req: EvmPayerTransferRequest): BuiltEvmTransferTx {
  if (req.amountAtomic <= 0n) {
    throw new RangeError('Transfer amount must be positive');
  }
  const from = getAddress(req.from);
  const deposit = getAddress(req.depositAddress);

  if (req.tokenAddress === null) {
    return {
      from,
      to: deposit,
      value: toHex(req.amountAtomic),
      data: '0x',
    };
  }

  const token = getAddress(req.tokenAddress);
  const data = encodeFunctionData({
    abi: ERC20_TRANSFER_ONLY_ABI,
    functionName: 'transfer',
    args: [deposit, req.amountAtomic],
  });
  return {
    from,
    to: token,
    value: '0x0',
    data,
  };
}

async function ensureAuthorizedSenderOnChain(
  provider: Eip1193Provider,
  expectedFrom: Address,
  expectedChainId: number,
): Promise<Address> {
  const rawExisting = await provider.request({ method: 'eth_accounts' });
  const existing: readonly string[] = Array.isArray(rawExisting)
    ? rawExisting.filter((item): item is string => typeof item === 'string')
    : [];
  const normalizedTarget = expectedFrom.toLowerCase();
  if (existing.some((a) => a.toLowerCase() === normalizedTarget)) {
    return expectedFrom;
  }

  const requested = (await provider.request({ method: 'eth_requestAccounts' })) as readonly string[];
  const authorized = requested[0];
  if (authorized === undefined) {
    throw new Error('Wallet returned no authorized accounts after switching networks');
  }

  const chainAfter = await readVerifiedEvmChainId(provider);
  if (chainAfter !== expectedChainId) {
    throw new EvmNetworkMismatchError(expectedChainId, chainAfter);
  }
  return getAddress(authorized);
}

export async function sendEvmPayerTransfer(
  provider: Eip1193Provider,
  req: EvmPayerTransferRequest,
  addChainParams?: EvmAddChainParams,
): Promise<Hex> {
  await switchOrAddEvmChain(provider, req.chainId, addChainParams);

  const verifiedChain = await readVerifiedEvmChainId(provider);
  if (verifiedChain !== req.chainId) {
    throw new EvmNetworkMismatchError(req.chainId, verifiedChain);
  }

  const sender = await ensureAuthorizedSenderOnChain(provider, req.from, req.chainId);
  const tx = buildEvmPayerTransferTx({ ...req, from: sender });
  return (await provider.request({
    method: 'eth_sendTransaction',
    params: [tx],
  })) as Hex;
}

export async function sendEvmSweepTx(
  provider: Eip1193Provider,
  params: {
    readonly chainId: number;
    readonly from: Address;
    readonly to: Address;
    readonly data: Hex;
  },
  addChainParams?: EvmAddChainParams,
): Promise<Hex> {
  await switchOrAddEvmChain(provider, params.chainId, addChainParams);
  const verifiedChain = await readVerifiedEvmChainId(provider);
  if (verifiedChain !== params.chainId) {
    throw new EvmNetworkMismatchError(params.chainId, verifiedChain);
  }

  const sender = await ensureAuthorizedSenderOnChain(provider, params.from, params.chainId);
  return (await provider.request({
    method: 'eth_sendTransaction',
    params: [
      {
        from: sender,
        to: getAddress(params.to),
        value: '0x0',
        data: params.data,
      },
    ],
  })) as Hex;
}
