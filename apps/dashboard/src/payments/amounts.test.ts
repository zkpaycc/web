import { describe, expect, it } from 'vitest';
import { REGISTRY } from '../../test/payments.ts';
import { amountToType, describeAmount, readAmount } from './amounts.ts';
import { assetsOn, findAsset } from './registry.ts';

const [USDC] = assetsOn(REGISTRY, 'eip155:84532');
const BNB_USDC = REGISTRY.assets.find(
  ({ network, symbol }) => network === 'eip155:56' && symbol === 'USDC',
);

describe('describeAmount', () => {
  it.each([
    ['25000000', '25.00 USDC'],
    ['1234567890', '1,234.56789 USDC'],
    ['1', '0.000001 USDC'],
  ])('shows %s of a listed token as %s', (amount, words) => {
    expect(describeAmount(REGISTRY, USDC?.id ?? '', BigInt(amount))).toBe(words);
  });

  it('uses the decimals of the network, which differ for the same symbol', () => {
    expect(describeAmount(REGISTRY, BNB_USDC?.id ?? '', 25n * 10n ** 18n)).toBe('25.00 USDC');
  });

  it('keeps a token that is not listed in its smallest unit', () => {
    const token = 'eip155:84532/erc20:0x90f79bf6eb2c4f870365e785982e1f101e93b906';

    expect(describeAmount(REGISTRY, token, 25000000n)).toBe(
      '25000000 smallest units of unknown token 0x90f7...b906',
    );
  });
});

describe('a typed amount', () => {
  it('goes to the smallest unit and back', () => {
    expect(readAmount(' 25.5 ', USDC)).toBe(25500000n);
    expect(amountToType(25500000n, USDC)).toBe('25.50');
  });

  it('is in the smallest unit for a token that is not listed', () => {
    expect(readAmount('25500000', undefined)).toBe(25500000n);
    expect(amountToType(25500000n, undefined)).toBe('25500000');
    expect(() => readAmount('25.5', undefined)).toThrow('at most 0 decimals');
  });
});

describe('findAsset', () => {
  it('finds an EVM token in any case, and a Solana token only as it is written', () => {
    const solana = REGISTRY.assets.find(({ id }) => id.startsWith('solana:') && id.includes('token'));

    expect(findAsset(REGISTRY, USDC?.id.toUpperCase().replace('EIP155', 'eip155') ?? '')).toBe(USDC);
    expect(findAsset(REGISTRY, solana?.id ?? '')).toBe(solana);
    expect(findAsset(REGISTRY, solana?.id.toLowerCase() ?? '')).toBeUndefined();
  });
});
