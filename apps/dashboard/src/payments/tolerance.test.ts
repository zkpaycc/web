import { describe, expect, it } from 'vitest';
import { basisPointsIn, toleranceToType } from './tolerance.ts';

describe('basisPointsIn', () => {
  it.each([
    ['0', 0],
    ['1', 100],
    [' 1.5 ', 150],
    ['0.05', 5],
    ['9.99', 999],
    ['10', 1000],
  ])('reads "%s" as %i hundredths of a percent', (typed, hundredths) => {
    expect(basisPointsIn(typed)).toBe(hundredths);
  });

  it.each(['', 'abc', '1,5', '-1', '1.', '.5', '1.005', '10.01', '99', '1e1', '0x1'])(
    'refuses "%s"',
    (typed) => {
      expect(() => basisPointsIn(typed)).toThrow(
        'Enter a percentage from 0 to 10, with at most two decimals.',
      );
    },
  );
});

describe('toleranceToType', () => {
  it.each([0, 5, 25, 100, 150, 999, 1000])('writes %i as it can be read again', (hundredths) => {
    expect(basisPointsIn(toleranceToType(hundredths))).toBe(hundredths);
  });
});
