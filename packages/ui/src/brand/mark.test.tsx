// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ZkpayLogo } from '../base/BrandMarks.tsx';
import { MARK_PATH, MARK_SIZE, OPEN_PATH } from './mark.ts';

type Point = readonly [x: number, y: number];

function cornersOf(path: string): Point[] {
  let x = 0;
  let y = 0;
  const corners: Point[] = [];
  for (const [, command = '', args = ''] of path.matchAll(/([a-z])([^a-z]*)/gi)) {
    const numbers = (args.match(/-?[\d.]+/g) ?? []).map(Number);
    const isRelative = command === command.toLowerCase();
    const axis = command.toUpperCase();
    if (axis === 'Z') continue;
    const last = numbers.at(-1) ?? 0;
    const nextX = axis === 'V' ? undefined : axis === 'H' ? last : numbers.at(-2);
    const nextY = axis === 'H' ? undefined : last;
    x = nextX === undefined ? x : isRelative ? x + nextX : nextX;
    y = nextY === undefined ? y : isRelative ? y + nextY : nextY;
    corners.push([x, y]);
  }
  return corners;
}

function sorted(points: readonly Point[]): string[] {
  return points.map(String).sort();
}

describe('mark', () => {
  const [first = '', second = ''] = MARK_PATH.split(/(?<=z)/);

  it('is one shape, used twice: the second half is the first turned 180 degrees', () => {
    const turned = cornersOf(first).map(([x, y]): Point => [MARK_SIZE - x, MARK_SIZE - y]);

    expect(cornersOf(first)).toHaveLength(8);
    expect(sorted(cornersOf(second))).toEqual(sorted(turned));
  });

  it('stays sharp at 16 px, where every corner lands on a whole pixel', () => {
    const offGrid = cornersOf(MARK_PATH)
      .flat()
      .filter((coordinate) => coordinate % (MARK_SIZE / 16) !== 0);

    expect(offGrid).toEqual([]);
  });

  it('has an open path that touches both halves at every corner', () => {
    const halves = new Set(cornersOf(MARK_PATH).map(String));

    expect(cornersOf(OPEN_PATH).filter((corner) => !halves.has(String(corner)))).toEqual([]);
  });
});

describe('ZkpayLogo', () => {
  afterEach(cleanup);

  it('is read out as "zkpay", because its letters are drawn', () => {
    render(<ZkpayLogo />);

    expect(screen.getByRole('img', { name: 'zkpay' })).toBeDefined();
  });

  it('takes the colour of the text around it', () => {
    const { container } = render(<ZkpayLogo />);

    expect(container.querySelector('svg')?.getAttribute('fill')).toBe('currentColor');
    expect(container.querySelector('[fill]:not([fill="currentColor"])')).toBeNull();
  });
});
