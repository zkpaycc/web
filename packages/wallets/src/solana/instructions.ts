export { COMPUTE_BUDGET_PROGRAM_ID } from '@zkpay/chains/solana';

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

export interface KitLikeInstruction {
  readonly programAddress: string;
  readonly accounts?: readonly { readonly address: string; readonly role: number }[];
  readonly data?: ArrayLike<number>;
}

/** The bits of an `AccountRole` in `@solana/kit`. */
const SIGNER_ROLE = 0b10;
const WRITABLE_ROLE = 0b01;

export function kitInstructionToWire({
  programAddress,
  accounts = [],
  data,
}: KitLikeInstruction): SolanaWireInstruction {
  return {
    programId: programAddress,
    accounts: accounts.map(({ address, role }) => ({
      address,
      isSigner: (role & SIGNER_ROLE) !== 0,
      isWritable: (role & WRITABLE_ROLE) !== 0,
    })),
    data: data === undefined ? new Uint8Array() : data instanceof Uint8Array ? data : Uint8Array.from(data),
  };
}
