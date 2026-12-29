import { describe, expect, it } from 'vitest';
import { POS_APP_NAME } from './index.ts';

describe('@zkpay/pos', () => {
  it('exports its name', () => {
    expect(POS_APP_NAME).toBe('@zkpay/pos');
  });
});
