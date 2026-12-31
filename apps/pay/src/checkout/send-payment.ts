import {
  connectEvmWallet,
  sendEvmAtomicOrPlainPayment,
  sendSolanaAtomicOrPlainPayment,
  sendSuiAtomicOrPlainPayment,
  sendSuiPayerTransfer,
  switchOrAddEvmChain,
  type Eip1193Provider,
  type SolanaWalletAdapter,
  type SuiWalletAdapter,
} from '@zkpay/wallets';
import { networkUrlOf, sumOf, type PipelineOptions, type VerifiedPayment } from '../pipeline.ts';
import { buildEvmAddChainParams, getRpcUrlsForNetwork } from '../rpc.ts';
import { evmChainId, rememberWallet, type BrowserWallet } from '../wallets/browser-wallets.ts';

export type PaymentExecutionMode = 'direct-settle' | 'plain-transfer';

export interface Transfer {
  readonly payment: VerifiedPayment;
  readonly amount: bigint;
  readonly isContractBusy?: boolean;
  readonly options: Pick<PipelineOptions, 'fetchFn' | 'rpcOverrideUrls'>;
}

export type TransferOutcome =
  | { readonly kind: 'sent'; readonly hash: string | undefined; readonly executionMode: PaymentExecutionMode }
  | { readonly kind: 'switched' };

export interface SendOptions {
  readonly onExecutionMode?: (mode: PaymentExecutionMode) => void;
  readonly onSubmitted?: () => void;
}

async function payFromEvmWallet(
  provider: Eip1193Provider,
  { payment, amount, options }: Transfer,
  sendOptions?: SendOptions,
): Promise<TransferOutcome> {
  const { decoded, anchor, display, balances } = payment;
  const chainId = evmChainId(display.caip2);
  const addChainParams = buildEvmAddChainParams(display.caip2, options.rpcOverrideUrls);
  const connected = await connectEvmWallet(provider);
  if (connected.chainId !== chainId) {
    await switchOrAddEvmChain(provider, chainId, addChainParams);
    return { kind: 'switched' };
  }

  const priorDepositBalance = sumOf(balances);
  const { hash, executionMode } = await sendEvmAtomicOrPlainPayment(
    provider,
    {
      id: decoded,
      anchor,
      chainId,
      from: connected.address,
      amountAtomic: amount,
      ...(priorDepositBalance > 0n ? { priorDepositBalance } : {}),
      ...(sendOptions?.onExecutionMode === undefined ? {} : { onExecutionMode: sendOptions.onExecutionMode }),
      ...(sendOptions?.onSubmitted === undefined ? {} : { onSubmitted: sendOptions.onSubmitted }),
    },
    addChainParams,
  );
  return { kind: 'sent', hash, executionMode };
}

async function payFromSolanaWallet(
  wallet: SolanaWalletAdapter,
  { payment, amount, options: { fetchFn = globalThis.fetch, rpcOverrideUrls } }: Transfer,
  sendOptions?: SendOptions,
): Promise<TransferOutcome> {
  const { decoded, anchor, display } = payment;
  const { signature, executionMode } = await sendSolanaAtomicOrPlainPayment({
    wallet,
    rpcUrl: networkUrlOf(payment),
    fallbackRpcUrls: getRpcUrlsForNetwork(display.caip2, rpcOverrideUrls),
    testnet: display.testnet,
    id: decoded,
    anchor,
    amountAtomic: amount,
    fetchFn,
    ...(sendOptions?.onExecutionMode === undefined ? {} : { onExecutionMode: sendOptions.onExecutionMode }),
  });
  return { kind: 'sent', hash: signature, executionMode };
}

async function payFromSuiWallet(
  wallet: SuiWalletAdapter,
  { payment: { decoded, anchor, deposit, display }, amount, isContractBusy = false, options }: Transfer,
  sendOptions?: SendOptions,
): Promise<TransferOutcome> {
  const { caip2, contractAddress: coinType } = display;
  const [rpcUrl, ...fallbackRpcUrls] = getRpcUrlsForNetwork(caip2, options.rpcOverrideUrls);
  const request = {
    wallet,
    chain: caip2,
    amountAtomic: amount,
    ...(rpcUrl === undefined ? {} : { rpcUrl, fallbackRpcUrls }),
    ...(options.fetchFn === undefined ? {} : { fetchFn: options.fetchFn }),
  };
  if (isContractBusy) {
    sendOptions?.onExecutionMode?.('plain-transfer');
    const hash = await sendSuiPayerTransfer({
      ...request,
      depositAddress: deposit.address,
      ...(coinType === undefined ? {} : { coinType }),
    });
    return { kind: 'sent', hash, executionMode: 'plain-transfer' };
  }
  const { digest, executionMode } = await sendSuiAtomicOrPlainPayment({ ...request, id: decoded, anchor });
  return { kind: 'sent', hash: digest, executionMode };
}

export function sendPayment(
  wallet: BrowserWallet,
  transfer: Transfer,
  sendOptions?: SendOptions,
): Promise<TransferOutcome> {
  rememberWallet(wallet.family, wallet.preferenceKey);
  switch (wallet.family) {
    case 'eip155':
      return payFromEvmWallet(wallet.provider, transfer, sendOptions).finally(wallet.refresh);
    case 'solana':
      return payFromSolanaWallet(wallet.adapter, transfer, sendOptions).finally(wallet.refresh);
    case 'sui':
      return payFromSuiWallet(wallet.adapter, transfer, sendOptions).finally(wallet.refresh);
  }
}
