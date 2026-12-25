// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { openPage } from '../test/render.tsx';
import { isHosted } from './buildMode.ts';

vi.mock(import('./buildMode.ts'), () => ({ isHosted: vi.fn(() => true) }));

afterEach(() => {
  cleanup();
  vi.mocked(isHosted).mockReset();
  window.history.replaceState(null, '', '/');
});

const PATHS = ['/', '/new', '/x', '/x/zkpay1abc', `/x/addr/eip155/0x${'1'.repeat(40)}`, '/p/zkpay1abc', '/o'];

it.each(PATHS)('ends %s on pay.zkpay.cc with the terms, privacy and support links', (path) => {
  openPage(path);

  const links = within(screen.getByRole('contentinfo')).getAllByRole('link');
  expect(links.map((link) => link.getAttribute('href'))).toEqual([
    'https://zkpay.cc/terms',
    'https://zkpay.cc/privacy',
    'https://zkpay.cc/support',
  ]);
});

it('has no such links on a mirror, which zkpay does not run', () => {
  vi.mocked(isHosted).mockReturnValue(false);

  openPage('/new');

  expect(screen.queryByRole('contentinfo')).toBeNull();
});
