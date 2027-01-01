import { ASSOCIATED_TOKEN_PROGRAM_ID, SYSTEM_PROGRAM_ID } from '@zkpay/sdk/solana';

export const COMPUTE_BUDGET_PROGRAM_ID = 'ComputeBudget111111111111111111111111111111' as const;

export interface SolanaAccountMeta {
  readonly address: string;
  readonly isSigner: boolean;
  readonly isWritable: boolean;
}

export interface SolanaWireInstruction {
  readonly programId: string;
  readonly accounts: readonly SolanaAccountMeta[];
  readonly data: Uint8Array;
}

export function buildCreateAtaIdempotentInstruction(params: {
  readonly payer: string;
  readonly ata: string;
  readonly owner: string;
  readonly mint: string;
  readonly tokenProgramId: string;
}): SolanaWireInstruction {
  return {
    programId: ASSOCIATED_TOKEN_PROGRAM_ID,
    accounts: [
      { address: params.payer, isSigner: true, isWritable: true },
      { address: params.ata, isSigner: false, isWritable: true },
      { address: params.owner, isSigner: false, isWritable: false },
      { address: params.mint, isSigner: false, isWritable: false },
      { address: SYSTEM_PROGRAM_ID, isSigner: false, isWritable: false },
      { address: params.tokenProgramId, isSigner: false, isWritable: false },
    ],
    data: Uint8Array.from([1]),
  };
}

export interface KitLikeInstruction {
  readonly programAddress: string;
  readonly accounts?: readonly { readonly address: string; readonly role: number }[];
  readonly data?: Uint8Array;
}

/** The bits of an `AccountRole` in `@solana/kit`. */
const SIGNER_ROLE = 0b10;
const WRITABLE_ROLE = 0b01;

export function kitInstructionToWire({
  programAddress,
  accounts = [],
  data = new Uint8Array(),
}: KitLikeInstruction): SolanaWireInstruction {
  return {
    programId: programAddress,
    accounts: accounts.map(({ address, role }) => ({
      address,
      isSigner: (role & SIGNER_ROLE) !== 0,
      isWritable: (role & WRITABLE_ROLE) !== 0,
    })),
    data,
  };
}
