// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { PayApp } from './App.tsx';
import { isHosted } from './buildMode.ts';

vi.mock(import('./buildMode.ts'), async (importOriginal) => ({
  ...(await importOriginal()),
  isHosted: vi.fn(() => true),
}));

afterEach(cleanup);

it('ends every page on pay.zkpay.cc with the terms, privacy and support links', () => {
  render(<PayApp initialPathname="/new" apiBaseUrl={null} />);

  expect(within(screen.getByRole('contentinfo')).getAllByRole('link')).toHaveLength(3);
});

it('leaves them out on a mirror, which zkpay does not run', () => {
  vi.mocked(isHosted).mockReturnValue(false);

  render(<PayApp initialPathname="/new" apiBaseUrl={null} />);

  expect(screen.queryByRole('contentinfo')).toBeNull();
});
