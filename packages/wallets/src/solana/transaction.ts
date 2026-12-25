import { decodeSolanaPubkeyRaw } from '@zkpay/sdk/solana';
import { encodeBase58 } from './base58.ts';
import { ByteReader } from './byte-reader.ts';
import type { SolanaAccountMeta, SolanaWireInstruction } from './instructions.ts';

const SIGNATURE_BYTES = 64;
const KEY_BYTES = 32;
/** Set in the first byte of a message with a version. A legacy message starts with its number of signers. */
const VERSION_FLAG = 0x80;
const NO_LOOKUP_TABLES: readonly Uint8Array[] = [];

export interface SolanaTransaction {
  readonly version: 'legacy' | 0;
  readonly feePayer: string;
  readonly recentBlockhash: string;
  readonly instructions: readonly SolanaWireInstruction[];
}

export interface SignedTransaction extends SolanaTransaction {
  /** One for each signer. The fee payer signs first, and that signature names the transaction. */
  readonly signatures: readonly string[];
}

interface AccountFlags {
  readonly isSigner: boolean;
  readonly isWritable: boolean;
}

export function compileSolanaTransaction({
  version,
  feePayer,
  recentBlockhash,
  instructions,
}: SolanaTransaction): Uint8Array {
  const accounts = orderedAccounts(feePayer, instructions);
  const addresses = accounts.map(({ address }) => address);
  const signers = accounts.filter(({ isSigner }) => isSigner);
  const others = accounts.filter(({ isSigner }) => !isSigner);
  const message = [
    signers.length,
    readonlyCount(signers),
    readonlyCount(others),
    ...withCount(addresses.map(decodeSolanaPubkeyRaw)),
    ...decodeSolanaPubkeyRaw(recentBlockhash),
    ...withCount(instructions.map((instruction) => compileInstruction(instruction, addresses))),
  ];
  const emptySignatures = signers.map(() => new Uint8Array(SIGNATURE_BYTES));
  return Uint8Array.from([
    ...withCount(emptySignatures),
    ...(version === 0 ? [VERSION_FLAG, ...message, ...withCount(NO_LOOKUP_TABLES)] : message),
  ]);
}

/** Signers come before the others, and in both groups the writable accounts before the read-only ones. */
function orderedAccounts(
  feePayer: string,
  instructions: readonly SolanaWireInstruction[],
): readonly SolanaAccountMeta[] {
  const flags = new Map<string, AccountFlags>([[feePayer, { isSigner: true, isWritable: true }]]);
  const add = (address: string, { isSigner, isWritable }: AccountFlags): void => {
    const known = flags.get(address);
    flags.set(address, {
      isSigner: isSigner || known?.isSigner === true,
      isWritable: isWritable || known?.isWritable === true,
    });
  };
  for (const { programId, accounts } of instructions) {
    add(programId, { isSigner: false, isWritable: false });
    for (const { address, ...use } of accounts) add(address, use);
  }
  const rank = ({ isSigner, isWritable }: AccountFlags): number => (isSigner ? 0 : 2) + (isWritable ? 0 : 1);
  return [...flags]
    .map(([address, use]) => ({ address, ...use }))
    .sort((left, right) => rank(left) - rank(right));
}

function readonlyCount(accounts: readonly AccountFlags[]): number {
  return accounts.filter(({ isWritable }) => !isWritable).length;
}

function compileInstruction(
  { programId, accounts, data }: SolanaWireInstruction,
  addresses: readonly string[],
): readonly number[] {
  return [
    addresses.indexOf(programId),
    ...compactU16(accounts.length),
    ...accounts.map(({ address }) => addresses.indexOf(address)),
    ...compactU16(data.length),
    ...data,
  ];
}

function withCount(items: readonly Iterable<number>[]): readonly number[] {
  return [...compactU16(items.length), ...items.flatMap((item) => [...item])];
}

/** Seven bits to a byte, the lowest first. The eighth bit says that another byte follows. */
function compactU16(value: number): readonly number[] {
  return value < 0x80 ? [value] : [(value & 0x7f) | 0x80, ...compactU16(value >> 7)];
}

/** Reads only what this package writes: no lookup tables, no later versions and nothing behind the message. */
export function decodeSolanaTransaction(bytes: Uint8Array): SignedTransaction {
  const reader = new ByteReader(bytes);
  const signatures = reader.list(() => encodeBase58(reader.bytes(SIGNATURE_BYTES)));
  const first = reader.byte();
  const isLegacy = first < VERSION_FLAG;
  const signerCount = isLegacy ? first : reader.byte();
  const readonlySigners = reader.byte();
  const readonlyOthers = reader.byte();
  const addresses = reader.list(() => encodeBase58(reader.bytes(KEY_BYTES)));
  const recentBlockhash = encodeBase58(reader.bytes(KEY_BYTES));

  const accountAt = (index: number): SolanaAccountMeta => {
    const address = addresses[index];
    if (address === undefined) throw new RangeError(`The transaction has no account ${String(index)}`);
    const isSigner = index < signerCount;
    const firstReadonly = isSigner ? signerCount - readonlySigners : addresses.length - readonlyOthers;
    return { address, isSigner, isWritable: index < firstReadonly };
  };
  const instructions = reader.list(() => ({
    programId: accountAt(reader.byte()).address,
    accounts: reader.list(() => accountAt(reader.byte())),
    data: Uint8Array.from(reader.list(() => reader.byte())),
  }));

  const lookupTableCount = isLegacy ? 0 : reader.compactU16();
  const isKnownForm = isLegacy || first === VERSION_FLAG;
  if (!isKnownForm || signatures.length !== signerCount || lookupTableCount > 0 || !reader.isAtEnd) {
    throw new RangeError('This page does not know this form of a transaction');
  }
  const version = isLegacy ? 'legacy' : 0;
  return { version, signatures, feePayer: accountAt(0).address, recentBlockhash, instructions };
}
