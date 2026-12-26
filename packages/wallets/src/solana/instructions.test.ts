import { SYSTEM_PROGRAM_ID, TOKEN_PROGRAM_ID, deriveSolanaAta, parseSolanaAddress } from '@zkpay/sdk/solana';
import { describe, expect, it } from 'vitest';
import { keyOf } from '../../test/bytes.ts';
import { buildSolanaPayerTransferInstructions, kitInstructionToWire } from './instructions.ts';

const PAYER = keyOf(1);
const DEPOSIT = keyOf(2);
const REFERENCE = keyOf(3);
const MINT = keyOf(4);

function ataOf(owner: string): string {
  return deriveSolanaAta(
    parseSolanaAddress(owner),
    parseSolanaAddress(TOKEN_PROGRAM_ID),
    parseSolanaAddress(MINT),
  ).address;
}

describe('the instructions of a payment', () => {
  const PAYMENT = {
    feePayer: PAYER,
    depositAddress: DEPOSIT,
    amountAtomic: 258n,
    referenceAddress: REFERENCE,
  };

  it('move SOL with one transfer that names the payment', () => {
    const instructions = buildSolanaPayerTransferInstructions(PAYMENT);

    expect(instructions.at(-1)).toEqual({
      programId: SYSTEM_PROGRAM_ID,
      accounts: [
        { address: PAYER, isSigner: true, isWritable: true },
        { address: DEPOSIT, isSigner: false, isWritable: true },
        { address: REFERENCE, isSigner: false, isWritable: false },
      ],
      data: Uint8Array.of(2, 0, 0, 0, 2, 1, 0, 0, 0, 0, 0, 0),
    });
  });

  it('move a token to the token account of the deposit, which they create if it is missing', () => {
    const token = { mint: MINT, tokenProgramId: TOKEN_PROGRAM_ID, decimals: 6 };

    const instructions = buildSolanaPayerTransferInstructions({ ...PAYMENT, token });

    expect(instructions.at(-2)).toMatchObject({
      accounts: [
        { address: PAYER },
        { address: ataOf(DEPOSIT) },
        { address: DEPOSIT },
        { address: MINT },
        {},
        {},
      ],
      data: Uint8Array.of(1),
    });
    expect(instructions.at(-1)).toEqual({
      programId: TOKEN_PROGRAM_ID,
      accounts: [
        { address: ataOf(PAYER), isSigner: false, isWritable: true },
        { address: MINT, isSigner: false, isWritable: false },
        { address: ataOf(DEPOSIT), isSigner: false, isWritable: true },
        { address: PAYER, isSigner: true, isWritable: false },
        { address: REFERENCE, isSigner: false, isWritable: false },
      ],
      data: Uint8Array.of(12, 2, 1, 0, 0, 0, 0, 0, 0, 6),
    });
  });

  it('can move the largest amount that a transfer can hold', () => {
    const [transfer] = buildSolanaPayerTransferInstructions({
      ...PAYMENT,
      amountAtomic: 2n ** 64n - 1n,
    }).slice(-1);

    expect(transfer?.data).toEqual(Uint8Array.of(2, 0, 0, 0, ...new Uint8Array(8).fill(255)));
  });

  it.each([0n, -1n, 2n ** 64n, 2n ** 64n + 258n])('are not built for an amount of %s', (amountAtomic) => {
    expect(() => buildSolanaPayerTransferInstructions({ ...PAYMENT, amountAtomic })).toThrow(RangeError);
  });

  it('are not built for a program that is not one of the two token programs', () => {
    const token = { mint: MINT, tokenProgramId: keyOf(77), decimals: 6 };

    expect(() => buildSolanaPayerTransferInstructions({ ...PAYMENT, token })).toThrow(keyOf(77));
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
