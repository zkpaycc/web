import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  SYSTEM_PROGRAM_ID,
  TOKEN_2022_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  deriveSolanaAta,
  parseSolanaAddress,
} from '@zkpay/sdk/solana';

export const COMPUTE_BUDGET_PROGRAM_ID = 'ComputeBudget111111111111111111111111111111' as const;

const SOL_TRANSFER_COMPUTE_UNITS = 25_000;
const TOKEN_TRANSFER_COMPUTE_UNITS = 120_000;
const LARGEST_AMOUNT = 2n ** 64n - 1n;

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

export interface SolanaToken {
  readonly mint: string;
  readonly tokenProgramId: string;
  readonly decimals: number;
}

export interface SolanaPayerTransferRequest {
  readonly feePayer: string;
  readonly depositAddress: string;
  readonly amountAtomic: bigint;
  readonly referenceAddress: string;
  readonly token?: SolanaToken;
}

function writeU32Le(value: number): Uint8Array {
  const buf = new Uint8Array(4);
  new DataView(buf.buffer).setUint32(0, value, true);
  return buf;
}

function writeU64Le(value: bigint): Uint8Array {
  const buf = new Uint8Array(8);
  new DataView(buf.buffer).setBigUint64(0, value, true);
  return buf;
}

export function buildComputeUnitLimitInstruction(units: number): SolanaWireInstruction {
  const data = new Uint8Array(5);
  data[0] = 2;
  data.set(writeU32Le(units), 1);
  return {
    programId: COMPUTE_BUDGET_PROGRAM_ID,
    accounts: [],
    data,
  };
}

export function buildComputeUnitPriceInstruction(microLamports: bigint): SolanaWireInstruction {
  const data = new Uint8Array(9);
  data[0] = 3;
  data.set(writeU64Le(microLamports), 1);
  return {
    programId: COMPUTE_BUDGET_PROGRAM_ID,
    accounts: [],
    data,
  };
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

export function buildSystemTransferInstruction(params: {
  readonly from: string;
  readonly to: string;
  readonly lamports: bigint;
  readonly referenceAddress: string;
}): SolanaWireInstruction {
  const data = new Uint8Array(12);
  data.set(writeU32Le(2), 0);
  data.set(writeU64Le(params.lamports), 4);
  return {
    programId: SYSTEM_PROGRAM_ID,
    accounts: [
      { address: params.from, isSigner: true, isWritable: true },
      { address: params.to, isSigner: false, isWritable: true },
      { address: params.referenceAddress, isSigner: false, isWritable: false },
    ],
    data,
  };
}

export function buildTransferCheckedInstruction(params: {
  readonly sourceAta: string;
  readonly mint: string;
  readonly destinationAta: string;
  readonly owner: string;
  readonly amount: bigint;
  readonly decimals: number;
  readonly tokenProgramId: string;
  readonly referenceAddress: string;
}): SolanaWireInstruction {
  const data = new Uint8Array(10);
  data[0] = 12;
  data.set(writeU64Le(params.amount), 1);
  data[9] = params.decimals;
  return {
    programId: params.tokenProgramId,
    accounts: [
      { address: params.sourceAta, isSigner: false, isWritable: true },
      { address: params.mint, isSigner: false, isWritable: false },
      { address: params.destinationAta, isSigner: false, isWritable: true },
      { address: params.owner, isSigner: true, isWritable: false },
      { address: params.referenceAddress, isSigner: false, isWritable: false },
    ],
    data,
  };
}

export function buildSolanaPayerTransferInstructions({
  feePayer,
  depositAddress,
  amountAtomic,
  referenceAddress,
  token,
}: SolanaPayerTransferRequest): readonly SolanaWireInstruction[] {
  if (amountAtomic <= 0n || amountAtomic > LARGEST_AMOUNT) {
    throw new RangeError(`A transfer on Solana moves between 1 and ${String(LARGEST_AMOUNT)} units`);
  }
  if (token === undefined) {
    return [
      buildComputeUnitLimitInstruction(SOL_TRANSFER_COMPUTE_UNITS),
      buildComputeUnitPriceInstruction(0n),
      buildSystemTransferInstruction({
        from: feePayer,
        to: depositAddress,
        lamports: amountAtomic,
        referenceAddress,
      }),
    ];
  }

  const { mint, tokenProgramId, decimals } = token;
  if (!isTokenProgram(tokenProgramId)) {
    throw new RangeError(`${tokenProgramId} is not a token program`);
  }
  const depositAta = ataOf(depositAddress, token);
  return [
    buildComputeUnitLimitInstruction(TOKEN_TRANSFER_COMPUTE_UNITS),
    buildComputeUnitPriceInstruction(0n),
    buildCreateAtaIdempotentInstruction({
      payer: feePayer,
      ata: depositAta,
      owner: depositAddress,
      mint,
      tokenProgramId,
    }),
    buildTransferCheckedInstruction({
      sourceAta: ataOf(feePayer, token),
      mint,
      destinationAta: depositAta,
      owner: feePayer,
      amount: amountAtomic,
      decimals,
      tokenProgramId,
      referenceAddress,
    }),
  ];
}

export function isTokenProgram(programId: string): boolean {
  return programId === TOKEN_PROGRAM_ID || programId === TOKEN_2022_PROGRAM_ID;
}

function ataOf(owner: string, { mint, tokenProgramId }: SolanaToken): string {
  return deriveSolanaAta(
    parseSolanaAddress(owner),
    parseSolanaAddress(tokenProgramId),
    parseSolanaAddress(mint),
  ).address;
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
