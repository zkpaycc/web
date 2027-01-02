import { ASSOCIATED_TOKEN_PROGRAM_ID, SYSTEM_PROGRAM_ID, TOKEN_PROGRAM_ID } from '@zkpay/chains/solana';
import { getCreateAssociatedTokenIdempotentInstruction } from '@zkpay/chains/solana/sweep';
import { describe, expect, it } from 'vitest';
import { keyOf } from '../../test/bytes.ts';
import { kitInstructionToWire } from './instructions.ts';

const PAYER = keyOf(1);

describe('the instruction that opens a token account', () => {
  it('converts @zkpay/chains ATA instruction to wire format', () => {
    const [ata, owner, mint] = [keyOf(2), keyOf(3), keyOf(4)];
    const ix = getCreateAssociatedTokenIdempotentInstruction({
      payer: PAYER as Parameters<typeof getCreateAssociatedTokenIdempotentInstruction>[0]['payer'],
      ata: ata as Parameters<typeof getCreateAssociatedTokenIdempotentInstruction>[0]['ata'],
      owner: owner as Parameters<typeof getCreateAssociatedTokenIdempotentInstruction>[0]['owner'],
      mint: mint as Parameters<typeof getCreateAssociatedTokenIdempotentInstruction>[0]['mint'],
      tokenProgram: TOKEN_PROGRAM_ID as Parameters<
        typeof getCreateAssociatedTokenIdempotentInstruction
      >[0]['tokenProgram'],
    });

    expect(kitInstructionToWire(ix)).toEqual({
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
