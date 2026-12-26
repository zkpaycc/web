// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { savedFiles } from '../../test/downloads.ts';
import { closeBrowser, openApp, signedInOwner, type World } from '../../test/open-app.tsx';
import { paymentWith } from '../../test/payments.ts';
import { click } from '../../test/page.ts';
import type { Payment } from '../api/types.ts';

describe('RecoveryKitScreen', () => {
  let world: World;
  let payment: Payment;

  beforeEach(async () => {
    world = await signedInOwner();
    payment = await paymentWith();
    world.merchant.payments = Array.from({ length: 101 }, () => payment);
    openApp(world.api, '/test/settings/recovery-kit');
    await screen.findByRole('button', { name: 'Make my recovery kit' });
  });

  afterEach(closeBrowser);

  it('holds more payments than one page of the list', async () => {
    const files = savedFiles();
    click('Make my recovery kit');

    await screen.findByText(/^Your kit is ready, with 101 payments\./);
    click('Download ids.jsonl');

    const lines = (await files[0]?.content.text())?.trimEnd().split('\n') ?? [];
    expect(files[0]?.name).toBe('ids.jsonl');
    expect(lines).toHaveLength(101);
    expect(JSON.parse(lines[0] ?? '')).toMatchObject({
      id: payment.id,
      deposit_address: payment.deposit_address,
    });
  });

  it('offers no kit when not everything could be read', async () => {
    world.api.failNext('GET', '/v2/exports', 'lost');
    click('Make my recovery kit');

    expect(await screen.findByText(/^No answer from zkpay/)).toBeDefined();
    expect(screen.queryByRole('button', { name: /^Download/ })).toBeNull();
    click('Make my recovery kit');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Download MANIFEST.json' })).toBeDefined();
    });
  });
});
