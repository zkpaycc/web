// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Checkbox } from './Checkbox.tsx';
import { DateField } from './DateField.tsx';
import { SelectField } from './SelectField.tsx';

afterEach(cleanup);

describe('SelectField', () => {
  it('is found by its label and tells which option was chosen', () => {
    const onChange = vi.fn();
    const options = [
      { value: 'base', label: 'Base' },
      { value: 'sui', label: 'Sui' },
    ];
    render(<SelectField label="Network" value="base" options={options} onChange={onChange} />);

    fireEvent.change(screen.getByLabelText('Network'), { target: { value: 'sui' } });

    expect(onChange).toHaveBeenCalledExactlyOnceWith('sui');
  });
});

describe('Checkbox', () => {
  it('is found by its words and tells its next state', () => {
    const onChange = vi.fn();
    render(
      <Checkbox checked={false} onChange={onChange}>
        I saved it
      </Checkbox>,
    );

    fireEvent.click(screen.getByLabelText('I saved it'));

    expect(onChange).toHaveBeenCalledExactlyOnceWith(true);
  });
});

describe('DateField', () => {
  it('is found by its label and gives the day as text', () => {
    const onChange = vi.fn();
    render(<DateField label="Created from" value="" onChange={onChange} />);

    fireEvent.change(screen.getByLabelText('Created from'), { target: { value: '2026-12-01' } });

    expect(onChange).toHaveBeenCalledExactlyOnceWith('2026-12-01');
  });
});
