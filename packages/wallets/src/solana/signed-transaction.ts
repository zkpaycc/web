import { encodeBase58 } from './base58.ts';
import { COMPUTE_BUDGET_PROGRAM_ID } from './instructions.ts';
import { SIGNATURE_BYTES, decodeSolanaTransaction } from './transaction.ts';

/** Phantom adds instructions of this program (https://docs.phantom.com/developer-powertools/lighthouse). */
const LIGHTHOUSE_PROGRAM_ID = 'L2TExMFKdjpN9kozasaurPirfHy9P8sbXoAN1qA3S95';

/** Programs that set the fee or check the outcome, and can't pay anyone. */
const PROGRAMS_FOR_THE_WALLET: readonly string[] = [COMPUTE_BUDGET_PROGRAM_ID, LIGHTHOUSE_PROGRAM_ID];

export function meansTheSame(signed: Uint8Array, asked: Uint8Array): boolean {
  try {
    return meaningOf(signed) === meaningOf(asked);
  } catch {
    return false;
  }
}

function meaningOf(bytes: Uint8Array): string {
  const { signatures, instructions, ...transaction } = decodeSolanaTransaction(bytes);
  return JSON.stringify({
    ...transaction,
    signerCount: signatures.length,
    instructions: instructions.filter(({ programId }) => !PROGRAMS_FOR_THE_WALLET.includes(programId)),
  });
}

/** The fee payer signs first, right after the count of signatures, and this signature names the transaction. */
export function signatureOf(signed: Uint8Array): string {
  return encodeBase58(signed.slice(1, 1 + SIGNATURE_BYTES));
}
