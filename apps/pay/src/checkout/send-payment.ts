import { digest } from '@zkpay/core';
import { formatSolanaAddress } from '@zkpay/sdk/solana';
import { SUI_NATIVE_COIN_TYPE } from '@zkpay/sdk/sui';
import {
  connectEvmWallet,
  fetchSolanaMintInfo,
  sendEvmPayerTransfer,
  sendSolanaPayerTransfer,
  sendSuiPayerTransfer,
  switchOrAddEvmChain,
  type Eip1193Provider,
  type SolanaWalletAdapter,
  type SuiWalletAdapter,
} from '@zkpay/wallets';
import type { Address } from 'viem';
import { networkUrlOf, type PipelineOptions, type VerifiedPayment } from '../pipeline.ts';
import { buildEvmAddChainParams } from '../rpc.ts';
import { evmChainId, type BrowserWallet } from '../wallets/browser-wallets.ts';

export interface Transfer {
  readonly payment: VerifiedPayment;
  readonly amount: bigint;
  readonly options: Pick<PipelineOptions, 'fetchFn' | 'rpcOverrideUrls'>;
}

/** Changing the network and paying take two clicks, so that nobody confirms a transfer without meaning to. */
export type TransferOutcome = { readonly kind: 'sent'; readonly hash: string } | { readonly kind: 'switched' };

async function payFromEvmWallet(
  provider: Eip1193Provider,
  { payment, amount, options }: Transfer,
): Promise<TransferOutcome> {
  const { display, deposit } = payment;
  const chainId = evmChainId(display.caip2);
  const addChainParams = buildEvmAddChainParams(display.caip2, options.rpcOverrideUrls);
  const connected = await connectEvmWallet(provider);
  if (connected.chainId !== chainId) {
    await switchOrAddEvmChain(provider, chainId, addChainParams);
    return { kind: 'switched' };
  }

  const hash = await sendEvmPayerTransfer(
    provider,
    {
      chainId,
      from: connected.address,
      depositAddress: deposit.address as Address,
      amountAtomic: amount,
      tokenAddress: (display.contractAddress as Address | undefined) ?? null,
    },
    addChainParams,
  );
  return { kind: 'sent', hash };
}

interface SolanaToken {
  readonly mint: string;
  readonly tokenProgramId: string;
  readonly decimals: number;
}

async function solanaToken(
  { coin, deposit, display }: VerifiedPayment,
  rpcUrl: string,
  fetchFn: typeof fetch,
): Promise<SolanaToken | undefined> {
  const mint = display.contractAddress;
  if (mint === undefined) return undefined;
  const { tokenProgram } = deposit.extras;
  return display.registryAsset !== undefined && typeof tokenProgram === 'string'
    ? { mint, tokenProgramId: tokenProgram, decimals: coin.decimals }
    : { mint, ...(await fetchSolanaMintInfo(rpcUrl, mint, fetchFn)) };
}

async function payFromSolanaWallet(
  wallet: SolanaWalletAdapter,
  { payment, amount, options: { fetchFn = globalThis.fetch } }: Transfer,
): Promise<TransferOutcome> {
  const { decoded, deposit, display } = payment;
  const rpcUrl = networkUrlOf(payment);
  const token = await solanaToken(payment, rpcUrl, fetchFn);
  const hash = await sendSolanaPayerTransfer({
    wallet,
    rpcUrl,
    chain: display.testnet ? 'solana:devnet' : 'solana:mainnet',
    depositAddress: deposit.address,
    amountAtomic: amount,
    referenceAddress: formatSolanaAddress(digest(decoded.payload)),
    ...(token === undefined ? {} : { token }),
    fetchFn,
  });
  return { kind: 'sent', hash };
}

async function payFromSuiWallet(
  wallet: SuiWalletAdapter,
  { payment: { deposit, display }, amount }: Transfer,
): Promise<TransferOutcome> {
  const hash = await sendSuiPayerTransfer({
    wallet,
    chain: display.caip2,
    depositAddress: deposit.address,
    amountAtomic: amount,
    coinType: display.contractAddress ?? SUI_NATIVE_COIN_TYPE,
  });
  return { kind: 'sent', hash };
}

export function sendPayment(wallet: BrowserWallet, transfer: Transfer): Promise<TransferOutcome> {
  switch (wallet.family) {
    case 'eip155':
      return payFromEvmWallet(wallet.provider, transfer).finally(wallet.refresh);
    case 'solana':
      return payFromSolanaWallet(wallet.adapter, transfer);
    case 'sui':
      return payFromSuiWallet(wallet.adapter, transfer);
  }
}
