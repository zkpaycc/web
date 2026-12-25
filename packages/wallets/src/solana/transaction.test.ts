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

    expect(decoded).toMatchObject({ version, signaturesCount: 3, recentBlockhash: BLOCKHASH });
    expect(decoded.instructions).toEqual(WIRE_INSTRUCTIONS);
  });
});
