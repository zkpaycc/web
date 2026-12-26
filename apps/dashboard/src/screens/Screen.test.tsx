// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { closeBrowser, openApp, signedInOwner, type World } from '../../test/open-app.tsx';

vi.mock('./TeamScreen.tsx', () => {
  throw new TypeError('Failed to fetch dynamically imported module');
});

describe('a screen whose file is gone since the last deploy', () => {
  let world: World;

  beforeEach(async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    world = await signedInOwner();
  });

  afterEach(closeBrowser);

  it('offers to reload the page, and leaves the menu in place', async () => {
    openApp(world.api, '/test/settings/team');

    expect(await screen.findByRole('heading', { name: 'This page stopped working' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Reload the page' })).toBeDefined();
    expect(screen.getByRole('link', { name: 'Payments' })).toBeDefined();
  });
});
