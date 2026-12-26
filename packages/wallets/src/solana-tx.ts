import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  SYSTEM_PROGRAM_ID,
  TOKEN_2022_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  deriveSolanaAta,
  parseSolanaAddress,
} from '@zkpay/sdk/solana';
import { decodeBase58, encodeBase58 } from './solana-and-sui.ts';
import type { SolanaWalletAdapter } from './types.ts';

export const COMPUTE_BUDGET_PROGRAM_ID = 'ComputeBudget111111111111111111111111111111' as const;
export const CLASSIC_SPL_ATA_SIZE = 165 as const;
export const TOKEN_2022_MIN_ATA_SIZE = 170 as const;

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

export interface DecodedSolanaWireTransaction {
  readonly version: 'legacy' | 0;
  readonly signaturesCount: number;
  readonly recentBlockhash: string;
  readonly instructions: readonly SolanaWireInstruction[];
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

function readU32Le(bytes: Uint8Array, offset: number): number {
  return new DataView(bytes.buffer, bytes.byteOffset + offset, 4).getUint32(0, true);
}

function readU64Le(bytes: Uint8Array, offset: number): bigint {
  return new DataView(bytes.buffer, bytes.byteOffset + offset, 8).getBigUint64(0, true);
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

function decodeBase64(encoded: string): Uint8Array {
  const bin = atob(encoded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function encodeBase64(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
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

/**
 * Semantic instruction check on wallet-signed Solana payer transactions (`D-172`, `PAY-11`):
 * allows wallet-adjusted compute budget or guard instructions while rejecting any alteration
 * to transfer program, destination/ATA, mint, decimals, amount, or digest reference.
 */
export function verifySignedSolanaTransferTransaction(
  signedTxBytes: Uint8Array,
  expected: {
    readonly depositAddress: string;
    readonly amountAtomic: bigint;
    readonly referenceAddress: string;
    readonly token?: {
      readonly mint: string;
      readonly tokenProgramId: string;
      readonly decimals: number;
      readonly depositAta: string;
    };
  },
): void {
  const tamperedMsg = "Your wallet changed this payment, so this page didn't send it. Copy the address instead.";
  let decoded: DecodedSolanaWireTransaction;
  try {
    decoded = decodeSolanaTransaction(signedTxBytes);
  } catch {
    throw new Error(tamperedMsg);
  }

  if (expected.token === undefined) {
    const sysTransfers = decoded.instructions.filter(
      (ix) => ix.programId === SYSTEM_PROGRAM_ID && ix.data.length >= 12 && readU32Le(ix.data, 0) === 2,
    );
    if (sysTransfers.length !== 1) {
      throw new Error(tamperedMsg);
    }
    const ix = sysTransfers[0];
    if (ix === undefined) throw new Error(tamperedMsg);
    const amount = readU64Le(ix.data, 4);
    const dest = ix.accounts[1];
    const ref = ix.accounts[2];
    if (
      amount !== expected.amountAtomic ||
      dest?.address !== expected.depositAddress ||
      ref?.address !== expected.referenceAddress ||
      ref.isSigner ||
      ref.isWritable
    ) {
      throw new Error(tamperedMsg);
    }
    const unexpectedTokenTransfers = decoded.instructions.some(
      (i) => i.programId === TOKEN_PROGRAM_ID || i.programId === TOKEN_2022_PROGRAM_ID,
    );
    if (unexpectedTokenTransfers) {
      throw new Error(tamperedMsg);
    }
    return;
  }

  const tokenTransfers = decoded.instructions.filter(
    (ix) =>
      (ix.programId === TOKEN_PROGRAM_ID || ix.programId === TOKEN_2022_PROGRAM_ID) &&
      ix.data.length >= 10 &&
      ix.data[0] === 12,
  );
  if (tokenTransfers.length !== 1) {
    throw new Error(tamperedMsg);
  }
  const ix = tokenTransfers[0];
  if (ix === undefined) throw new Error(tamperedMsg);
  const amount = readU64Le(ix.data, 1);
  const decimals = ix.data[9];
  const mintAcc = ix.accounts[1];
  const destAtaAcc = ix.accounts[2];
  const refAcc = ix.accounts[4];

  if (
    ix.programId !== expected.token.tokenProgramId ||
    amount !== expected.amountAtomic ||
    decimals !== expected.token.decimals ||
    mintAcc?.address !== expected.token.mint ||
    destAtaAcc?.address !== expected.token.depositAta ||
    refAcc?.address !== expected.referenceAddress ||
    refAcc.isSigner ||
    refAcc.isWritable
  ) {
    throw new Error(tamperedMsg);
  }

  const unexpectedSolTransfers = decoded.instructions.some(
    (i) => i.programId === SYSTEM_PROGRAM_ID && i.data.length >= 12 && readU32Le(i.data, 0) === 2,
  );
  if (unexpectedSolTransfers) {
    throw new Error(tamperedMsg);
  }
}

interface JsonRpcResponse<T> {
  readonly result?: T;
  readonly error?: { readonly code: number; readonly message: string };
}

/** A node said this, not the wallet, so nobody should read it as the wallet's words. */
export class SolanaNodeError extends Error {}

async function solanaRpcPost<T>(
  rpcUrl: string,
  method: string,
  params: readonly unknown[],
  fetchFn: typeof fetch = globalThis.fetch,
): Promise<T> {
  const res = await fetchFn(rpcUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  if (!res.ok) {
    throw new SolanaNodeError(`Solana RPC HTTP ${String(res.status)}`);
  }
  const body = (await res.json()) as JsonRpcResponse<T>;
  if (body.error !== undefined) {
    throw new SolanaNodeError(`Solana RPC ${String(body.error.code)}: ${body.error.message}`);
  }
  if (!('result' in body) || body.result === undefined) {
    throw new SolanaNodeError('Solana RPC response missing result');
  }
  return body.result;
}

export async function fetchSolanaMinimumRent(
  rpcUrl: string,
  dataSizeBytes: number,
  fetchFn: typeof fetch = globalThis.fetch,
): Promise<bigint> {
  const lamports = await solanaRpcPost<number | string>(
    rpcUrl,
    'getMinimumBalanceForRentExemption',
    [dataSizeBytes],
    fetchFn,
  );
  return BigInt(lamports);
}

export async function fetchSolanaAccountExists(
  rpcUrl: string,
  accountAddress: string,
  fetchFn: typeof fetch = globalThis.fetch,
): Promise<boolean> {
  const result = await solanaRpcPost<{ readonly value: unknown }>(
    rpcUrl,
    'getAccountInfo',
    [accountAddress, { encoding: 'base64', commitment: 'confirmed' }],
    fetchFn,
  );
  return result.value !== null && result.value !== undefined;
}

export async function fetchSolanaMintInfo(
  rpcUrl: string,
  mintAddress: string,
  fetchFn: typeof fetch = globalThis.fetch,
): Promise<{ readonly decimals: number; readonly tokenProgramId: string; readonly ataSize: number }> {
  const result = await solanaRpcPost<{
    readonly value: { readonly owner: string; readonly data: readonly [string, string] } | null;
  }>(
    rpcUrl,
    'getAccountInfo',
    [mintAddress, { encoding: 'base64', commitment: 'confirmed' }],
    fetchFn,
  );
  if (result.value === null) {
    throw new Error(`Solana mint account ${mintAddress} not found`);
  }
  const raw = decodeBase64(result.value.data[0]);
  if (raw.length < 45) {
    throw new Error(`Solana mint account ${mintAddress} has invalid data length`);
  }
  const tokenProgramId = result.value.owner;
  const ataSize =
    tokenProgramId === TOKEN_2022_PROGRAM_ID ? TOKEN_2022_MIN_ATA_SIZE : CLASSIC_SPL_ATA_SIZE;
  return {
    decimals: raw[44] ?? 0,
    tokenProgramId,
    ataSize,
  };
}

export async function fetchSolanaLatestBlockhash(
  rpcUrl: string,
  fetchFn: typeof fetch = globalThis.fetch,
): Promise<{ readonly blockhash: string; readonly lastValidBlockHeight: bigint }> {
  const result = await solanaRpcPost<{
    readonly value: { readonly blockhash: string; readonly lastValidBlockHeight: number | string };
  }>(rpcUrl, 'getLatestBlockhash', [{ commitment: 'confirmed' }], fetchFn);
  return {
    blockhash: result.value.blockhash,
    lastValidBlockHeight: BigInt(result.value.lastValidBlockHeight),
  };
}

export async function broadcastSignedSolanaTransaction(
  rpcUrl: string,
  signedTxBytes: Uint8Array,
  fetchFn: typeof fetch = globalThis.fetch,
): Promise<string> {
  return await solanaRpcPost<string>(
    rpcUrl,
    'sendTransaction',
    [encodeBase64(signedTxBytes), { encoding: 'base64', skipPreflight: false, maxRetries: 0 }],
    fetchFn,
  );
}

/**
 * Signs and submits a Solana payer transfer (`PAY-11`):
 * - Uses `solana:signTransaction` + semantic instruction verification + RPC broadcast when available
 * - Falls back to `solana:signAndSendTransaction` when a wallet exposes only that feature.
 */
export async function sendSolanaPayerTransfer(params: {
  readonly wallet: SolanaWalletAdapter;
  readonly rpcUrl: string;
  readonly chain: string;
  readonly depositAddress: string;
  readonly amountAtomic: bigint;
  readonly referenceAddress: string;
  readonly token?: {
    readonly mint: string;
    readonly tokenProgramId: string;
    readonly decimals: number;
  };
  readonly fetchFn?: typeof fetch;
}): Promise<string> {
  const fetchFn = params.fetchFn ?? globalThis.fetch;
  const { publicKey } = await params.wallet.connect();
  const feePayer = publicKey.toBase58();
  const { blockhash } = await fetchSolanaLatestBlockhash(params.rpcUrl, fetchFn);
  const { instructions, depositAta } = buildSolanaPayerTransferInstructions({
    feePayer,
    depositAddress: params.depositAddress,
    amountAtomic: params.amountAtomic,
    referenceAddress: params.referenceAddress,
    ...(params.token !== undefined ? { token: params.token } : {}),
  });

  const version: 'legacy' | 0 =
    params.wallet.supportedTransactionVersions?.includes(0) === true ? 0 : 'legacy';
  const unsignedBytes = compileSolanaTransaction({
    version,
    feePayer,
    recentBlockhash: blockhash,
    instructions,
  });

  if (typeof params.wallet.signTransaction === 'function') {
    const { signedTransaction } = await params.wallet.signTransaction({
      transaction: unsignedBytes,
      chain: params.chain,
    });
    verifySignedSolanaTransferTransaction(signedTransaction, {
      depositAddress: params.depositAddress,
      amountAtomic: params.amountAtomic,
      referenceAddress: params.referenceAddress,
      ...(params.token !== undefined && depositAta !== undefined
        ? { token: { ...params.token, depositAta } }
        : {}),
    });
    return await broadcastSignedSolanaTransaction(params.rpcUrl, signedTransaction, fetchFn);
  }

  if (typeof params.wallet.signAndSendTransaction === 'function') {
    const { signature } = await params.wallet.signAndSendTransaction({
      transaction: unsignedBytes,
      chain: params.chain,
    });
    return signature;
  }

  throw new Error(`${params.wallet.name} does not support Solana transaction signing`);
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

/**
 * Signs and submits Solana Forward (`sweep_native` / `sweep_token`) or deposit ATA creation
 * instructions as a v0 transaction (`EXP-04`).
 */
export async function sendSolanaOperatorInstructions(params: {
  readonly wallet: SolanaWalletAdapter;
  readonly rpcUrl: string;
  readonly chain: string;
  readonly feePayer: string;
  readonly instructions: readonly SolanaWireInstruction[];
  readonly requireV0?: boolean;
  readonly fetchFn?: typeof fetch;
}): Promise<string> {
  const fetchFn = params.fetchFn ?? globalThis.fetch;
  const supportsV0 = params.wallet.supportedTransactionVersions?.includes(0) === true;
  if (params.requireV0 === true && !supportsV0) {
    throw new Error(
      `${params.wallet.name} does not advertise v0 transaction support. Use the zkpay-recover CLI command below.`,
    );
  }
  const { blockhash } = await fetchSolanaLatestBlockhash(params.rpcUrl, fetchFn);
  const unsignedBytes = compileSolanaTransaction({
    version: supportsV0 ? 0 : 'legacy',
    feePayer: params.feePayer,
    recentBlockhash: blockhash,
    instructions: params.instructions,
  });

  if (typeof params.wallet.signTransaction === 'function') {
    const { signedTransaction } = await params.wallet.signTransaction({
      transaction: unsignedBytes,
      chain: params.chain,
    });
    return await broadcastSignedSolanaTransaction(params.rpcUrl, signedTransaction, fetchFn);
  }

  if (typeof params.wallet.signAndSendTransaction === 'function') {
    const { signature } = await params.wallet.signAndSendTransaction({
      transaction: unsignedBytes,
      chain: params.chain,
    });
    return signature;
  }

  throw new Error(`${params.wallet.name} does not support Solana transaction signing`);
}
