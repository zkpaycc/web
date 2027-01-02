import type { EvmUnsignedSweepPayload } from '@zkpay/chains/evm/sweep';
import type { SuiReader } from '@zkpay/chains/sui';
import type { SuiUnsignedSweepPayload } from '@zkpay/chains/sui/sweep';
import {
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
import { networkUrlOf, sumOf, type PipelineOptions, type VerifiedPayment } from '../../pipeline.ts';
import { buildEvmAddChainParams, getRpcUrlsForNetwork } from '../../rpc.ts';
import { evmChainId, rememberWallet, type BrowserWallet } from '../../wallets/browser-wallets.ts';

export interface Forward {
  readonly payment: VerifiedPayment;
  readonly options: Pick<PipelineOptions, 'fetchFn' | 'rpcOverrideUrls'>;
}

async function forwardOnEvm(provider: Eip1193Provider, { payment, options }: Forward): Promise<string> {
  const { anchor, balances, decoded, display } = payment;
  const { assetRef, caip19, caip2 } = display;
  const [buildSweep, { address }] = await Promise.all([
    import('@zkpay/chains/evm/sweep').then((sdk) => sdk.buildSweep),
    connectEvmWallet(provider),
  ]);
  const sweep = await buildSweep(decoded, anchor, [assetRef], {
    sender: address,
    balances: { [caip19]: sumOf(balances) },
  });
  const { to, data } = sweep.payload as EvmUnsignedSweepPayload;
  return sendEvmSweepTx(
    provider,
    { chainId: evmChainId(caip2), from: address, to, data },
    buildEvmAddChainParams(caip2, options.rpcOverrideUrls),
  );
}

interface SolanaTransaction {
  readonly feePayer: string;
  readonly instructions: readonly SolanaWireInstruction[];
  readonly requireV0: boolean;
}

function sendOnSolana(
  wallet: SolanaWalletAdapter,
  { payment, options: { fetchFn = globalThis.fetch, rpcOverrideUrls } }: Forward,
  transaction: SolanaTransaction,
): Promise<string> {
  return sendSolanaOperatorInstructions({
    ...transaction,
    wallet,
    rpcUrl: networkUrlOf(payment),
    fallbackRpcUrls: getRpcUrlsForNetwork(payment.display.caip2, rpcOverrideUrls),
    testnet: payment.display.testnet,
    fetchFn,
  });
}

async function forwardOnSolana(wallet: SolanaWalletAdapter, forward: Forward): Promise<string> {
  const { anchor, balances, decoded, display } = forward.payment;
  const [buildSweep, { publicKey }] = await Promise.all([
    import('@zkpay/chains/solana/sweep').then((sdk) => sdk.buildSweep),
    wallet.connect(),
  ]);
  const sender = publicKey.toBase58();
  const sweep = buildSweep(decoded, anchor, [display.assetRef], {
    sender,
    assetDetails: [{ asset: display.assetRef, amount: sumOf(balances) }],
  });
  const { instructions } = sweep.payload as { readonly instructions: readonly KitLikeInstruction[] };
  return sendOnSolana(wallet, forward, {
    feePayer: sender,
    instructions: instructions.map(kitInstructionToWire),
    requireV0: true,
  });
}

async function forwardOnSui(wallet: SuiWalletAdapter, { payment }: Forward): Promise<string> {
  const { anchor, balances, decoded, display, reader } = payment;
  const [buildSweep, [account]] = await Promise.all([
    import('@zkpay/chains/sui/sweep').then((sdk) => sdk.buildSweep),
    wallet.connect(),
  ]);
  if (account === undefined) throw new Error(`${wallet.name} returned no account`);
  const sweep = await buildSweep(decoded, anchor, [display.assetRef], {
    sender: account.address,
    reader: reader as SuiReader,
    addressBalancesByAsset: {
      [display.caip19]: balances[0]?.parts?.['addressBalance'] ?? 0n,
    },
  });
  return sendSuiSweepTx({
    wallet,
    chain: display.caip2,
    address: account.address,
    transaction: (sweep.payload as SuiUnsignedSweepPayload).transaction,
  });
}

export function forwardMoney(wallet: BrowserWallet, forward: Forward): Promise<string> {
  rememberWallet(wallet.family, wallet.preferenceKey);
  switch (wallet.family) {
    case 'eip155':
      return forwardOnEvm(wallet.provider, forward).finally(wallet.refresh);
    case 'solana':
      return forwardOnSolana(wallet.adapter, forward).finally(wallet.refresh);
    case 'sui':
      return forwardOnSui(wallet.adapter, forward).finally(wallet.refresh);
  }
}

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
  rememberWallet(wallet.family, wallet.preferenceKey);
  const [{ getCreateAssociatedTokenIdempotentInstruction }, { publicKey }] = await Promise.all([
    import('@zkpay/chains/solana/sweep'),
    wallet.adapter.connect(),
  ]);
  const payer = publicKey.toBase58();
  type AtaParams = Parameters<typeof getCreateAssociatedTokenIdempotentInstruction>[0];
  const ix = getCreateAssociatedTokenIdempotentInstruction({
    payer: payer as AtaParams['payer'],
    ata: ata as AtaParams['ata'],
    owner: address as AtaParams['owner'],
    mint: mint as AtaParams['mint'],
    tokenProgram: tokenProgramId as AtaParams['tokenProgram'],
  });
  return sendOnSolana(wallet.adapter, forward, {
    feePayer: payer,
    instructions: [kitInstructionToWire(ix)],
    requireV0: false,
  }).finally(wallet.refresh);
}
