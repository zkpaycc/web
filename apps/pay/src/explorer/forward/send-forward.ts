import type { SuiReader } from '@zkpay/core';
import {
  buildCreateAtaIdempotentInstruction,
  connectEvmWallet,
  kitInstructionToWire,
  sendEvmSweepTx,
  sendSolanaOperatorInstructions,
  sendSuiSweepTx,
  type Eip1193Provider,
  type KitLikeInstruction,
  type SolanaWalletAdapter,
  type SolanaWireInstruction,
  type SuiWalletAdapter,
} from '@zkpay/wallets';
import type { Address, Hex } from 'viem';
import { networkUrlOf, sumOf, type PipelineOptions, type VerifiedPayment } from '../../pipeline.ts';
import { buildEvmAddChainParams } from '../../rpc.ts';
import { evmChainId, type BrowserWallet } from '../../wallets/browser-wallets.ts';

export interface Forward {
  readonly payment: VerifiedPayment;
  readonly options: Pick<PipelineOptions, 'fetchFn' | 'rpcOverrideUrls'>;
}

async function forwardOnEvm(provider: Eip1193Provider, { payment, options }: Forward): Promise<string> {
  const { anchor, balances, decoded, display } = payment;
  const { assetRef, caip19, caip2 } = display;
  const [{ buildSweep }, { address }] = await Promise.all([
    import('@zkpay/sdk/evm/sweep'),
    connectEvmWallet(provider),
  ]);
  const sweep = await buildSweep(decoded, anchor, [assetRef], {
    sender: address,
    balances: { [caip19]: sumOf(balances) },
  });
  const { to, data } = sweep.payload as { readonly to: Address; readonly data: Hex };
  return sendEvmSweepTx(
    provider,
    { chainId: evmChainId(caip2), from: address, to, data },
    buildEvmAddChainParams(caip2, options.rpcOverrideUrls),
  );
}

async function sendOnSolana(
  wallet: SolanaWalletAdapter,
  { payment, options: { fetchFn = globalThis.fetch } }: Forward,
  build: (sender: string) => readonly SolanaWireInstruction[],
  requireV0: boolean,
): Promise<string> {
  const { publicKey } = await wallet.connect();
  const sender = publicKey.toBase58();
  return sendSolanaOperatorInstructions({
    wallet,
    rpcUrl: networkUrlOf(payment),
    chain: payment.display.testnet ? 'solana:devnet' : 'solana:mainnet',
    feePayer: sender,
    instructions: build(sender),
    requireV0,
    fetchFn,
  });
}

async function forwardOnSolana(wallet: SolanaWalletAdapter, forward: Forward): Promise<string> {
  const { anchor, balances, decoded, display } = forward.payment;
  const { buildSweep } = await import('@zkpay/sdk/solana/sweep');
  const build = (sender: string): readonly SolanaWireInstruction[] => {
    const { payload } = buildSweep(decoded, anchor, [display.assetRef], {
      sender,
      assetDetails: [{ asset: display.assetRef, amount: sumOf(balances) }],
    });
    return (payload as { readonly instructions: readonly KitLikeInstruction[] }).instructions.map(kitInstructionToWire);
  };
  return sendOnSolana(wallet, forward, build, true);
}

async function forwardOnSui(wallet: SuiWalletAdapter, { payment }: Forward): Promise<string> {
  const { anchor, balances, decoded, display, reader } = payment;
  const { buildSweep } = await import('@zkpay/sdk/sui/sweep');
  const [account] = await wallet.connect();
  if (account === undefined) throw new Error(`${wallet.name} returned no account`);
  const sweep = await buildSweep(decoded, anchor, [display.assetRef], {
    sender: account.address,
    reader: reader as SuiReader,
    addressBalancesByAsset: {
      [display.caip19]: balances.find(({ form }) => form === 'address-balance')?.amount ?? 0n,
    },
  });
  return sendSuiSweepTx({
    wallet,
    chain: display.caip2,
    address: account.address,
    transaction: (sweep.payload as { readonly transaction: unknown }).transaction,
  });
}

export function forwardMoney(wallet: BrowserWallet, forward: Forward): Promise<string> {
  switch (wallet.family) {
    case 'eip155':
      return forwardOnEvm(wallet.provider, forward).finally(wallet.refresh);
    case 'solana':
      return forwardOnSolana(wallet.adapter, forward);
    case 'sui':
      return forwardOnSui(wallet.adapter, forward);
  }
}

/** Until this account exists, some exchanges can't send the token. */
export async function createTokenAccount(wallet: BrowserWallet, forward: Forward): Promise<string> {
  const { address, extras } = forward.payment.deposit;
  const { depositAta: ata, mint, tokenProgram: tokenProgramId } = extras;
  if (
    wallet.family !== 'solana' ||
    typeof ata !== 'string' ||
    typeof mint !== 'string' ||
    typeof tokenProgramId !== 'string'
  ) {
    throw new Error('Only a token payment on Solana has a token account');
  }
  const build = (payer: string): readonly SolanaWireInstruction[] => [
    buildCreateAtaIdempotentInstruction({ payer, ata, owner: address, mint, tokenProgramId }),
  ];
  return sendOnSolana(wallet.adapter, forward, build, false);
}
