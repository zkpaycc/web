const PERCENT = /^(\d{1,2})(?:\.(\d{1,2}))?$/;
const MOST_BASIS_POINTS = 1_000;

export function toleranceToType(basisPoints: number): string {
  return String(basisPoints / 100);
}

export function basisPointsIn(typed: string): number {
  const [, whole = '', fraction = ''] = PERCENT.exec(typed.trim()) ?? [];
  const basisPoints = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (whole === '' || basisPoints > MOST_BASIS_POINTS) {
    throw new Error('Enter a percentage from 0 to 10, with at most two decimals.');
  }
  return basisPoints;
}
