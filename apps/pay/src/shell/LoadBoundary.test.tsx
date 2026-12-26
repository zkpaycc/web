// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { renderScreen } from '../../test/render.tsx';
import { LoadBoundary } from './LoadBoundary.tsx';

function Broken(): never {
  throw new Error('This part did not load');
}

it('offers to load the page again, and makes no claim about money that it knows nothing about', () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  renderScreen(
    <LoadBoundary>
      <Broken />
    </LoadBoundary>,
  );

  expect(screen.getByRole('button', { name: 'Load again' })).toBeDefined();
  expect(screen.getByRole('alert').textContent).not.toMatch(/sent/i);
});
