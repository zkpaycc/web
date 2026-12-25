const PERCENT = /^(\d{1,2})(?:\.(\d{1,2}))?$/;
/** Hundredths of a percent. */
const MOST = 1_000;

export function toleranceToType(hundredths: number): string {
  return String(hundredths / 100);
}

/** The typed percentage in hundredths of a percent. Throws with words for the person who typed it. */
export function readTolerance(typed: string): number {
  const [, whole = '', fraction = ''] = PERCENT.exec(typed.trim()) ?? [];
  const hundredths = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (whole === '' || hundredths > MOST) {
    throw new Error('Enter a percentage from 0 to 10, with at most two decimals.');
  }
  return hundredths;
}
