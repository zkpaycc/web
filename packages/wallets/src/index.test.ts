import { describe, expect, it } from 'vitest';
import { WALLETS_PACKAGE_NAME } from './index.ts';

describe('@zkpay/wallets scaffold', () => {
  it('exports the package identifier', () => {
    expect(WALLETS_PACKAGE_NAME).toBe('@zkpay/wallets');
  });
});
