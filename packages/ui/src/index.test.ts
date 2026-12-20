import { describe, expect, it } from 'vitest';
import { UI_PACKAGE_NAME } from './index.ts';

describe('@zkpay/ui scaffold', () => {
  it('exports the package identifier', () => {
    expect(UI_PACKAGE_NAME).toBe('@zkpay/ui');
  });
});
