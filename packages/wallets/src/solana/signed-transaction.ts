import { COMPUTE_BUDGET_PROGRAM_ID } from './instructions.ts';
import { decodeSolanaTransaction } from './transaction.ts';

/** Phantom and others add its instructions to protect the user (https://github.com/Jac0xb/lighthouse). */
const LIGHTHOUSE_PROGRAM_ID = 'L2TExMFKdjpN9kozasaurPirfHy9P8sbXoAN1qA3S95';

/** Programs that set the fee or check the outcome, and can't pay anyone. */
const PROGRAMS_FOR_THE_WALLET: readonly string[] = [COMPUTE_BUDGET_PROGRAM_ID, LIGHTHOUSE_PROGRAM_ID];

/** Whether the wallet has signed what it was asked to sign, apart from what is its own business. */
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
