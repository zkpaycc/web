import { ASSOCIATED_TOKEN_PROGRAM_ID, SYSTEM_PROGRAM_ID, TOKEN_PROGRAM_ID } from '@zkpay/sdk/solana';
import { describe, expect, it } from 'vitest';
import { keyOf } from '../../test/bytes.ts';
import { buildCreateAtaIdempotentInstruction, kitInstructionToWire } from './instructions.ts';

const PAYER = keyOf(1);

describe('the instruction that opens a token account', () => {
  it('has the payer pay for it, and accepts an account that is already open', () => {
    const [ata, owner, mint] = [keyOf(2), keyOf(3), keyOf(4)];

    expect(
      buildCreateAtaIdempotentInstruction({ payer: PAYER, ata, owner, mint, tokenProgramId: TOKEN_PROGRAM_ID }),
    ).toEqual({
      programId: ASSOCIATED_TOKEN_PROGRAM_ID,
      accounts: [
        { address: PAYER, isSigner: true, isWritable: true },
        { address: ata, isSigner: false, isWritable: true },
        { address: owner, isSigner: false, isWritable: false },
        { address: mint, isSigner: false, isWritable: false },
        { address: SYSTEM_PROGRAM_ID, isSigner: false, isWritable: false },
        { address: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
      ],
      data: Uint8Array.of(1),
    });
  });
});

describe('an instruction of @solana/kit', () => {
  it('may have neither accounts nor data', () => {
    expect(kitInstructionToWire({ programAddress: PAYER })).toEqual({
      programId: PAYER,
      accounts: [],
      data: new Uint8Array(),
    });
  });
});
