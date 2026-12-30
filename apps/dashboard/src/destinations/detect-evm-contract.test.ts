import type { Network } from '@zkpay/registry';
import { describe, expect, it } from 'vitest';
import { detectEvmContractMismatch } from './detect-evm-contract.ts';

const ETH = { caip2: 'eip155:1', name: 'Ethereum', family: 'eip155', testnet: false } as Network;
const BASE = { caip2: 'eip155:8453', name: 'Base', family: 'eip155', testnet: false } as Network;
const BSC = { caip2: 'eip155:56', name: 'BNB Smart Chain', family: 'eip155', testnet: false } as Network;

const ADDRESS = '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC';
const SAFE_CODE = new Uint8Array([0x60, 0x80, 0x60, 0x40]);
const EIP_7702 = new Uint8Array([0xef, 0x01, 0x00, ...new Uint8Array(20).fill(0xab)]);

describe('detectEvmContractMismatch', () => {
  it('warns when a smart contract exists on only a subset of selected networks', async () => {
    const mismatch = await detectEvmContractMismatch(ADDRESS, [ETH, BASE, BSC], (network) =>
      Promise.resolve(network.caip2 === BASE.caip2 ? SAFE_CODE : new Uint8Array()),
    );

    expect(mismatch).toEqual({ withCode: [BASE], withoutCode: [ETH, BSC] });
  });

  it('ignores 23-byte EIP-7702 delegation designators on EOAs', async () => {
    const mismatch = await detectEvmContractMismatch(ADDRESS, [ETH, BASE], (network) =>
      Promise.resolve(network.caip2 === ETH.caip2 ? EIP_7702 : new Uint8Array()),
    );

    expect(mismatch).toBeNull();
  });

  it('fails open when RPC reads throw', async () => {
    const mismatch = await detectEvmContractMismatch(ADDRESS, [ETH, BASE], (network) =>
      network.caip2 === BASE.caip2
        ? Promise.resolve(SAFE_CODE)
        : Promise.reject(new Error('rpc timeout')),
    );

    expect(mismatch).toBeNull();
  });

  it('returns null when every selected network has code or fewer than two networks are selected', async () => {
    expect(
      await detectEvmContractMismatch(ADDRESS, [ETH, BASE], () => Promise.resolve(SAFE_CODE)),
    ).toBeNull();
    expect(
      await detectEvmContractMismatch(ADDRESS, [BASE], () => Promise.resolve(SAFE_CODE)),
    ).toBeNull();
  });
});
