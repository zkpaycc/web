import { describe, expect, it } from 'vitest';
import { PAY_APP_NAME } from './index.ts';

describe('@zkpay/pay scaffold', () => {
  it('exports the package identifier', () => {
    expect(PAY_APP_NAME).toBe('@zkpay/pay');
  });
});
