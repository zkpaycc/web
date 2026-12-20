import { describe, expect, it } from 'vitest';
import { POS_APP_NAME } from './index.ts';

describe('@zkpay/pos scaffold', () => {
  it('exports the package identifier', () => {
    expect(POS_APP_NAME).toBe('@zkpay/pos');
  });
});
