import { encodeBase58 } from '../src/index.ts';
import { keyOf } from './bytes.ts';
import { NodeProblem, type NodeAnswers } from './solana-node.ts';
import { SIGNATURE } from './solana-wallet.ts';

export const BLOCKHASH = keyOf(9);
export const LAST_VALID_BLOCK_HEIGHT = 250;
export const CONFIRMED = { confirmationStatus: 'confirmed', err: null };

export function chainAt(blockHeight: number, status: object | null = null): NodeAnswers {
  const skippedSlots = 7;
  const slot = blockHeight + skippedSlots;
  return {
    getLatestBlockhash: () => ({
      context: { slot },
      value: { blockhash: BLOCKHASH, lastValidBlockHeight: LAST_VALID_BLOCK_HEIGHT },
    }),
    getEpochInfo: () => ({ blockHeight, absoluteSlot: slot }),
    getSignatureStatuses: () => ({ context: { slot }, value: [status] }),
    sendTransaction: () => encodeBase58(SIGNATURE),
  };
}

export function failedSimulation(err: unknown): NodeProblem {
  return new NodeProblem({
    error: {
      code: -32002,
      message: 'Transaction simulation failed: it can not work',
      data: { err, logs: [] },
    },
  });
}
