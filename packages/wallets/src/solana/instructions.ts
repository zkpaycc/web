import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  SYSTEM_PROGRAM_ID,
  deriveSolanaAta,
  parseSolanaAddress,
} from '@zkpay/sdk/solana';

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

export interface SolanaPayerTransferRequest {
  readonly feePayer: string;
  readonly depositAddress: string;
  readonly amountAtomic: bigint;
  readonly referenceAddress: string;
  readonly token?: {
    readonly mint: string;
    readonly tokenProgramId: string;
    readonly decimals: number;
  };
  readonly computeUnitLimit?: number;
  readonly computeUnitPriceMicroLamports?: bigint;
}

function writeU32Le(value: number): Uint8Array {
  const buf = new Uint8Array(4);
  new DataView(buf.buffer).setUint32(0, value >>> 0, true);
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
  data[9] = params.decimals & 0xff;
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

/**
 * Builds strictly transfer-only Solana payer instructions (`D-71`, `PAY-11`):
 * - Native SOL: `SetComputeUnitLimit` + `SetComputeUnitPrice` + `SystemProgram.Transfer` (with digest reference)
 * - SPL / Token-2022: `SetComputeUnitLimit` + `SetComputeUnitPrice` + `CreateIdempotent(depositAta)` + `TransferChecked` (with digest reference)
 */
export function buildSolanaPayerTransferInstructions(req: SolanaPayerTransferRequest): {
  readonly instructions: readonly SolanaWireInstruction[];
  readonly depositAta?: string;
} {
  if (req.amountAtomic <= 0n) {
    throw new RangeError('Solana transfer amount must be positive');
  }
  const cuLimit = req.computeUnitLimit ?? (req.token !== undefined ? 120_000 : 25_000);
  const cuPrice = req.computeUnitPriceMicroLamports ?? 0n;
  const instructions: SolanaWireInstruction[] = [
    buildComputeUnitLimitInstruction(cuLimit),
    buildComputeUnitPriceInstruction(cuPrice),
  ];

  if (req.token === undefined) {
    instructions.push(
      buildSystemTransferInstruction({
        from: req.feePayer,
        to: req.depositAddress,
        lamports: req.amountAtomic,
        referenceAddress: req.referenceAddress,
      }),
    );
    return { instructions };
  }

  const feePayerBytes = parseSolanaAddress(req.feePayer);
  const depositBytes = parseSolanaAddress(req.depositAddress);
  const mintBytes = parseSolanaAddress(req.token.mint);
  const tokenProgramBytes = parseSolanaAddress(req.token.tokenProgramId);

  const sourceAta = deriveSolanaAta(feePayerBytes, tokenProgramBytes, mintBytes).address;
  const depositAta = deriveSolanaAta(depositBytes, tokenProgramBytes, mintBytes).address;

  instructions.push(
    buildCreateAtaIdempotentInstruction({
      payer: req.feePayer,
      ata: depositAta,
      owner: req.depositAddress,
      mint: req.token.mint,
      tokenProgramId: req.token.tokenProgramId,
    }),
    buildTransferCheckedInstruction({
      sourceAta,
      mint: req.token.mint,
      destinationAta: depositAta,
      owner: req.feePayer,
      amount: req.amountAtomic,
      decimals: req.token.decimals,
      tokenProgramId: req.token.tokenProgramId,
      referenceAddress: req.referenceAddress,
    }),
  );

  return { instructions, depositAta };
}

export interface KitLikeInstruction {
  readonly programAddress: string;
  readonly accounts?: readonly { readonly address: string; readonly role: number }[];
  readonly data?: Uint8Array;
}

export function kitInstructionToWire(ix: KitLikeInstruction): SolanaWireInstruction {
  return {
    programId: ix.programAddress,
    accounts: (ix.accounts ?? []).map((a) => ({
      address: a.address,
      isSigner: a.role === 2 || a.role === 3,
      isWritable: a.role === 1 || a.role === 3,
    })),
    data: ix.data ?? new Uint8Array(0),
  };
}
