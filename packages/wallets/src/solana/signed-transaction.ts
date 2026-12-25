import { SYSTEM_PROGRAM_ID, TOKEN_2022_PROGRAM_ID, TOKEN_PROGRAM_ID } from '@zkpay/sdk/solana';
import { decodeSolanaTransaction, type DecodedSolanaWireTransaction } from './transaction.ts';

function readU32Le(bytes: Uint8Array, offset: number): number {
  return new DataView(bytes.buffer, bytes.byteOffset + offset, 4).getUint32(0, true);
}

function readU64Le(bytes: Uint8Array, offset: number): bigint {
  return new DataView(bytes.buffer, bytes.byteOffset + offset, 8).getBigUint64(0, true);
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
