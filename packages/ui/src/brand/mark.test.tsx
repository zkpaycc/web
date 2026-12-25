// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ZkpayLogo } from '../base/BrandMarks.tsx';

describe('ZkpayLogo', () => {
  let logo: HTMLElement;

  beforeEach(() => {
    render(<ZkpayLogo />);
    logo = screen.getByRole('img', { name: 'zkpay' });
  });

  afterEach(cleanup);

  it('draws one half twice, the second time turned around the centre, and then five letters', () => {
    const paths = [...logo.querySelectorAll('path')];
    const [half, turnedHalf, ...letters] = paths;

    expect(turnedHalf?.getAttribute('d')).toBe(half?.getAttribute('d'));
    expect(turnedHalf?.getAttribute('transform')).toBe('rotate(180 16 16)');
    expect(letters).toHaveLength(5);
    expect(new Set(paths.map((path) => path.getAttribute('d'))).size).toBe(6);
  });

  it('takes the colour of the text around it', () => {
    expect(logo.getAttribute('fill')).toBe('currentColor');
    expect(logo.querySelector('[fill]')).toBeNull();
  });
});
