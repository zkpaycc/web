import { decodeBase58, encodeBase58 } from './base58.ts';
import type { SolanaAccountMeta, SolanaWireInstruction } from './instructions.ts';

export interface DecodedSolanaWireTransaction {
  readonly version: 'legacy' | 0;
  readonly signaturesCount: number;
  readonly recentBlockhash: string;
  readonly instructions: readonly SolanaWireInstruction[];
}

function encodeCompactU16(value: number): Uint8Array {
  if (value < 0 || value > 0xffff) {
    throw new RangeError(`compact-u16 out of range: ${String(value)}`);
  }
  const out: number[] = [];
  let rem = value;
  for (;;) {
    let elem = rem & 0x7f;
    rem >>= 7;
    if (rem === 0) {
      out.push(elem);
      break;
    }
    elem |= 0x80;
    out.push(elem);
  }
  return Uint8Array.from(out);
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

function concatBytes(chunks: readonly Uint8Array[]): Uint8Array {
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Uint8Array(total);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

export function compileSolanaTransaction(params: {
  readonly version: 'legacy' | 0;
  readonly feePayer: string;
  readonly recentBlockhash: string;
  readonly instructions: readonly SolanaWireInstruction[];
}): Uint8Array {
  const metas = new Map<string, { isSigner: boolean; isWritable: boolean }>();
  const addMeta = (addr: string, isSigner: boolean, isWritable: boolean): void => {
    const existing = metas.get(addr);
    if (existing === undefined) {
      metas.set(addr, { isSigner, isWritable });
    } else {
      existing.isSigner = existing.isSigner || isSigner;
      existing.isWritable = existing.isWritable || isWritable;
    }
  };

  addMeta(params.feePayer, true, true);
  for (const ix of params.instructions) {
    addMeta(ix.programId, false, false);
    for (const acc of ix.accounts) {
      addMeta(acc.address, acc.isSigner, acc.isWritable);
    }
  }

  const writableSigners: string[] = [params.feePayer];
  const readonlySigners: string[] = [];
  const writableNonSigners: string[] = [];
  const readonlyNonSigners: string[] = [];

  for (const [addr, flags] of metas.entries()) {
    if (addr === params.feePayer) continue;
    if (flags.isSigner && flags.isWritable) writableSigners.push(addr);
    else if (flags.isSigner) readonlySigners.push(addr);
    else if (flags.isWritable) writableNonSigners.push(addr);
    else readonlyNonSigners.push(addr);
  }

  const allKeys = [
    ...writableSigners,
    ...readonlySigners,
    ...writableNonSigners,
    ...readonlyNonSigners,
  ];
  const keyIndex = new Map<string, number>(allKeys.map((k, i) => [k, i]));

  const numRequiredSignatures = writableSigners.length + readonlySigners.length;
  const numReadonlySigned = readonlySigners.length;
  const numReadonlyUnsigned = readonlyNonSigners.length;

  const keyBytes = allKeys.map((k) => {
    const raw = decodeBase58(k);
    if (raw.length !== 32) {
      throw new RangeError(`Expected 32-byte Solana key for "${k}", got ${String(raw.length)}`);
    }
    return raw;
  });

  const blockhashBytes = decodeBase58(params.recentBlockhash);
  if (blockhashBytes.length !== 32) {
    throw new RangeError(`Expected 32-byte Solana blockhash, got ${String(blockhashBytes.length)}`);
  }

  const compiledIxs = params.instructions.map((ix) => {
    const programIdx = keyIndex.get(ix.programId);
    if (programIdx === undefined) {
      throw new Error(`Missing program index for ${ix.programId}`);
    }
    const accIndices = Uint8Array.from(
      ix.accounts.map((a) => {
        const idx = keyIndex.get(a.address);
        if (idx === undefined) throw new Error(`Missing account index for ${a.address}`);
        return idx;
      }),
    );
    return concatBytes([
      Uint8Array.from([programIdx]),
      encodeCompactU16(accIndices.length),
      accIndices,
      encodeCompactU16(ix.data.length),
      ix.data,
    ]);
  });

  const messageChunks: Uint8Array[] = [
    ...(params.version === 0 ? [Uint8Array.from([0x80])] : []),
    Uint8Array.from([numRequiredSignatures, numReadonlySigned, numReadonlyUnsigned]),
    encodeCompactU16(keyBytes.length),
    ...keyBytes,
    blockhashBytes,
    encodeCompactU16(compiledIxs.length),
    ...compiledIxs,
    ...(params.version === 0 ? [Uint8Array.from([0x00])] : []),
  ];

  const sigPlaceholders = new Uint8Array(numRequiredSignatures * 64);
  return concatBytes([encodeCompactU16(numRequiredSignatures), sigPlaceholders, ...messageChunks]);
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
