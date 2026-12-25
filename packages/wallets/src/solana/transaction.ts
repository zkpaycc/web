import { decodeSolanaPubkeyRaw } from '@zkpay/sdk/solana';
import { encodeBase58 } from './base58.ts';
import type { SolanaAccountMeta, SolanaWireInstruction } from './instructions.ts';

const SIGNATURE_BYTES = 64;
/** Set in the first byte of a message with a version. A legacy message starts with its number of signers. */
const VERSION_FLAG = 0x80;
const NO_LOOKUP_TABLES: readonly Uint8Array[] = [];

export interface DecodedSolanaWireTransaction {
  readonly version: 'legacy' | 0;
  readonly signaturesCount: number;
  readonly recentBlockhash: string;
  readonly instructions: readonly SolanaWireInstruction[];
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
}: {
  readonly version: 'legacy' | 0;
  readonly feePayer: string;
  readonly recentBlockhash: string;
  readonly instructions: readonly SolanaWireInstruction[];
}): Uint8Array {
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

function decodeCompactU16(bytes: Uint8Array, offset: number): { readonly value: number; readonly nextOffset: number } {
  let value = 0;
  let shift = 0;
  let idx = offset;
  for (let i = 0; i < 3; i += 1) {
    const b = bytes[idx];
    if (b === undefined) {
      throw new RangeError('Unexpected EOF decoding compact-u16');
    }
    idx += 1;
    value |= (b & 0x7f) << shift;
    if ((b & 0x80) === 0) {
      return { value, nextOffset: idx };
    }
    shift += 7;
  }
  throw new RangeError('Invalid compact-u16 encoding');
}

export function decodeSolanaTransaction(bytes: Uint8Array): DecodedSolanaWireTransaction {
  const sigHeader = decodeCompactU16(bytes, 0);
  const signaturesCount = sigHeader.value;
  let offset = sigHeader.nextOffset + signaturesCount * 64;
  if (offset >= bytes.length) {
    throw new RangeError('Truncated Solana transaction');
  }

  let version: 'legacy' | 0 = 'legacy';
  const firstMsgByte = bytes[offset] ?? 0;
  if ((firstMsgByte & 0x80) !== 0) {
    const versionNum = firstMsgByte & 0x7f;
    if (versionNum !== 0) {
      throw new RangeError(`Unsupported Solana transaction version: ${String(versionNum)}`);
    }
    version = 0;
    offset += 1;
  }

  const numRequiredSignatures = bytes[offset] ?? 0;
  const numReadonlySigned = bytes[offset + 1] ?? 0;
  const numReadonlyUnsigned = bytes[offset + 2] ?? 0;
  offset += 3;

  const keyCount = decodeCompactU16(bytes, offset);
  offset = keyCount.nextOffset;
  const keys: string[] = [];
  for (let i = 0; i < keyCount.value; i += 1) {
    keys.push(encodeBase58(bytes.subarray(offset, offset + 32)));
    offset += 32;
  }

  const recentBlockhash = encodeBase58(bytes.subarray(offset, offset + 32));
  offset += 32;

  const ixCount = decodeCompactU16(bytes, offset);
  offset = ixCount.nextOffset;
  const instructions: SolanaWireInstruction[] = [];

  for (let i = 0; i < ixCount.value; i += 1) {
    const progIdx = bytes[offset] ?? 0;
    offset += 1;
    const accLen = decodeCompactU16(bytes, offset);
    offset = accLen.nextOffset;
    const accounts: SolanaAccountMeta[] = [];
    for (let j = 0; j < accLen.value; j += 1) {
      const idx = bytes[offset] ?? 0;
      offset += 1;
      const addr = keys[idx];
      if (addr === undefined) {
        throw new RangeError(`Account index ${String(idx)} out of bounds`);
      }
      const isSigner = idx < numRequiredSignatures;
      const isWritable = isSigner
        ? idx < numRequiredSignatures - numReadonlySigned
        : idx < keys.length - numReadonlyUnsigned;
      accounts.push({ address: addr, isSigner, isWritable });
    }
    const dataLen = decodeCompactU16(bytes, offset);
    offset = dataLen.nextOffset;
    const data = bytes.subarray(offset, offset + dataLen.value);
    offset += dataLen.value;
    const programId = keys[progIdx];
    if (programId === undefined) {
      throw new RangeError(`Program index ${String(progIdx)} out of bounds`);
    }
    instructions.push({ programId, accounts, data });
  }

  return { version, signaturesCount, recentBlockhash, instructions };
}
