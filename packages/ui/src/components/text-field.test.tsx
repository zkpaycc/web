// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TextField } from '@zkpay/ui/components/text-field';

afterEach(cleanup);

describe('TextField', () => {
  it.each([
    ['amount', 'text', 'decimal'],
    ['code', 'text', ''],
    ['url', 'url', ''],
    ['email', 'email', ''],
    ['text', 'text', ''],
  ] as const)('brings up the keyboard for a field of the kind "%s"', (kind, type, inputMode) => {
    render(<TextField label="Field" kind={kind} value="" onValueChange={() => undefined} />);

    const field = screen.getByRole<HTMLInputElement>('textbox', { name: 'Field' });
    expect([field.type, field.inputMode]).toEqual([type, inputMode]);
  });

  it('renders a native date input for kind "date"', () => {
    render(<TextField label="Created from" kind="date" value="2026-12-28" onValueChange={() => undefined} />);

    const field = screen.getByLabelText<HTMLInputElement>('Created from');
    expect(field.type).toBe('date');
    expect(field.value).toBe('2026-12-28');
  });
});
