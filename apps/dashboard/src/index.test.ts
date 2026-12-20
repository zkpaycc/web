import { describe, expect, it } from 'vitest';
import { DASHBOARD_APP_NAME } from './index.ts';

describe('@zkpay/dashboard scaffold', () => {
  it('exports the package identifier', () => {
    expect(DASHBOARD_APP_NAME).toBe('@zkpay/dashboard');
  });
});
