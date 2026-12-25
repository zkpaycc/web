import {
  AccountRole,
  address,
  appendTransactionMessageInstructions,
  blockhash,
  compileTransaction,
  createTransactionMessage,
  decompileTransactionMessage,
  getCompiledTransactionMessageDecoder,
  getTransactionDecoder,
  getTransactionEncoder,
  pipe,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
} from '@solana/kit';
import { describe, expect, it } from 'vitest';
import { keyOf, someBytes } from '../../test/bytes.ts';
import { encodeBase58 } from './base58.ts';
import { kitInstructionToWire } from './instructions.ts';
import { compileSolanaTransaction, decodeSolanaTransaction } from './transaction.ts';

const FEE_PAYER = keyOf(1);
const BLOCKHASH = keyOf(2);
const PROGRAM = keyOf(3);
const OTHER_PROGRAM = keyOf(4);

const INSTRUCTIONS = [
  { programAddress: address(PROGRAM), data: Uint8Array.of(2, 1) },
  {
    programAddress: address(OTHER_PROGRAM),
    accounts: [
      { address: address(keyOf(5)), role: AccountRole.READONLY },
      { address: address(FEE_PAYER), role: AccountRole.WRITABLE_SIGNER },
      { address: address(keyOf(6)), role: AccountRole.WRITABLE },
      { address: address(keyOf(7)), role: AccountRole.READONLY_SIGNER },
    ],
    data: someBytes(200),
  },
  {
    programAddress: address(PROGRAM),
    accounts: [{ address: address(keyOf(8)), role: AccountRole.WRITABLE_SIGNER }],
  },
];

const WIRE_INSTRUCTIONS = INSTRUCTIONS.map(kitInstructionToWire);

function builtWithKit(version: 'legacy' | 0): Uint8Array {
  const lifetime = { blockhash: blockhash(BLOCKHASH), lastValidBlockHeight: 1n };
  const message = pipe(
    createTransactionMessage({ version }),
    (draft) => setTransactionMessageFeePayer(address(FEE_PAYER), draft),
    (draft) => setTransactionMessageLifetimeUsingBlockhash(lifetime, draft),
    (draft) => appendTransactionMessageInstructions(INSTRUCTIONS, draft),
  );
  return Uint8Array.from(getTransactionEncoder().encode(compileTransaction(message)));
}

function builtHere(version: 'legacy' | 0): Uint8Array {
  return compileSolanaTransaction({
    version,
    feePayer: FEE_PAYER,
    recentBlockhash: BLOCKHASH,
    instructions: WIRE_INSTRUCTIONS,
  });
}

describe.each(['legacy', 0] as const)('a transaction of version %s', (version) => {
  it('says to @solana/kit what it was built from', () => {
    const { messageBytes, signatures } = getTransactionDecoder().decode(builtHere(version));
    const message = decompileTransactionMessage(getCompiledTransactionMessageDecoder().decode(messageBytes));

    expect(message.version).toBe(version);
    expect(message.feePayer.address).toBe(FEE_PAYER);
    expect(message.lifetimeConstraint).toMatchObject({ blockhash: BLOCKHASH });
    expect(message.instructions).toEqual(INSTRUCTIONS);
    expect(Object.keys(signatures)).toEqual([FEE_PAYER, keyOf(8), keyOf(7)]);
  });

  it('has the length that @solana/kit gives it', () => {
    expect(builtHere(version)).toHaveLength(builtWithKit(version).length);
  });

  it.each([
    ['@solana/kit', builtWithKit],
    ['this package', builtHere],
  ])('is read back when it comes from %s', (_origin, build) => {
    const decoded = decodeSolanaTransaction(build(version));

    expect(decoded).toEqual({
      version,
      signatures: Array.from({ length: 3 }, () => encodeBase58(new Uint8Array(64))),
      feePayer: FEE_PAYER,
      recentBlockhash: BLOCKHASH,
      instructions: WIRE_INSTRUCTIONS,
    });
  });

  it('is not read when any of its last bytes is missing', () => {
    const bytes = builtHere(version);

    for (let length = 0; length < bytes.length; length += 1) {
      expect(() => decodeSolanaTransaction(bytes.slice(0, length))).toThrow(RangeError);
    }
  });

  it('is not read when something stands behind it', () => {
    expect(() => decodeSolanaTransaction(Uint8Array.of(...builtHere(version), 0))).toThrow(RangeError);
  });

  it('is not read when it has fewer signatures than signers', () => {
    const bytes = builtHere(version);

    expect(() => decodeSolanaTransaction(Uint8Array.of(2, ...bytes.slice(1 + 64)))).toThrow(RangeError);
  });

  it('is not read when an instruction names an account that is not there', () => {
    const bytes = compileSolanaTransaction({
      version,
      feePayer: FEE_PAYER,
      recentBlockhash: BLOCKHASH,
      instructions: [{ programId: PROGRAM, accounts: [], data: new Uint8Array() }],
    });
    const programIndex = bytes.length - (version === 0 ? 4 : 3);

    expect(() => decodeSolanaTransaction(bytes.with(programIndex, 9))).toThrow(RangeError);
  });
});

describe('a transaction of a form that this package never writes', () => {
  const FIRST_BYTE_OF_THE_MESSAGE = 1 + 3 * 64;

  it('is not read when its version is a later one', () => {
    const bytes = builtHere(0).with(FIRST_BYTE_OF_THE_MESSAGE, 0x81);

    expect(() => decodeSolanaTransaction(bytes)).toThrow(RangeError);
  });

  it.each([
    ['takes accounts from a lookup table', [...someBytes(32), 1, 0, 0]],
    ['only says that it has a lookup table', []],
  ])('is not read when it %s', (_case, table) => {
    expect(() => decodeSolanaTransaction(Uint8Array.of(...builtHere(0).slice(0, -1), 1, ...table))).toThrow(
      RangeError,
    );
  });
});
