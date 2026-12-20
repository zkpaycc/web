import { describe, expect, it } from 'vitest';
import { I18N_PACKAGE_NAME } from './index.ts';

describe('@zkpay/i18n scaffold', () => {
  it('exports the package identifier', () => {
    expect(I18N_PACKAGE_NAME).toBe('@zkpay/i18n');
  });
});
