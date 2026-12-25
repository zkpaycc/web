import { useId, type ReactElement } from 'react';

export interface DateFieldProps {
  readonly label: string;
  /** `YYYY-MM-DD`, or empty. */
  readonly value: string;
  readonly onChange: (next: string) => void;
}

export function DateField({ label, value, onChange }: DateFieldProps): ReactElement {
  const id = useId();
  return (
    <div className="zk-field">
      <label className="zk-field__label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        type="date"
        className="zk-field__input"
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
    </div>
  );
}
