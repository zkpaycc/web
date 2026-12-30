import type { Network } from '@zkpay/registry';
import { getPublicRpcs } from '@zkpay/registry/public-rpcs';
import { createEip155Reader } from '@zkpay/sdk/evm';

const READ_TIMEOUT_MS = 4_000;
const EIP_7702_BYTES = 23;

export interface EvmContractMismatch {
  readonly withCode: readonly Network[];
  readonly withoutCode: readonly Network[];
}

export type CodeReader = (network: Network, address: string) => Promise<Uint8Array>;

function isEip7702Designator(code: Uint8Array): boolean {
  return (
    code.length === EIP_7702_BYTES &&
    code[0] === 0xef &&
    code[1] === 0x01 &&
    code[2] === 0x00
  );
}

function defaultReadCode(network: Network, address: string): Promise<Uint8Array> {
  return createEip155Reader(getPublicRpcs(network.caip2), {
    timeoutMs: READ_TIMEOUT_MS,
  }).getCode(address);
}

/** Fail-open check: warns when a smart contract exists on only some selected EVM networks. */
export async function detectEvmContractMismatch(
  address: string,
  networks: readonly Network[],
  readCode: CodeReader = defaultReadCode,
): Promise<EvmContractMismatch | null> {
  if (networks.length < 2) return null;
  const results = await Promise.all(
    networks.map(async (network) => {
      try {
        const code = await readCode(network, address);
        const hasContract = code.length > 0 && !isEip7702Designator(code);
        return { network, status: hasContract ? 'contract' : 'empty' } as const;
      } catch {
        return { network, status: 'unknown' } as const;
      }
    }),
  );
  const withCode = results.filter((r) => r.status === 'contract').map((r) => r.network);
  const withoutCode = results.filter((r) => r.status === 'empty').map((r) => r.network);
  if (withCode.length === 0 || withoutCode.length === 0) return null;
  return { withCode, withoutCode };
}
