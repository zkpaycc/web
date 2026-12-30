// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import packageJson from '../../package.json' with { type: 'json' };
import { closeBrowser, openApp, signedInOwner } from '../../test/open-app.tsx';
import { click } from '../../test/page.ts';

const sameRelease = packageJson.dependencies['@zkpay/sdk'].split('.', 2).join('.');

describe('QuickstartScreen', () => {
  afterEach(closeBrowser);

  it('uses clean apiKey-only createZkpay snippets with no destinations or ?? empty hacks', async () => {
    const world = await signedInOwner();
    openApp(world.api, '/test/developers/quickstart');

    const nextSnippet = (await screen.findByText(/createZkpay/)).textContent;
    expect(nextSnippet).toContain('process.env.ZKPAY_API_KEY!');
    expect(nextSnippet).not.toContain('destinations');
    expect(nextSnippet).not.toContain("?? ''");
    expect(screen.getByRole('main').textContent).toContain('savePaymentId(payment.id)');

    click('Express');
    const expressText = screen.getByRole('main').textContent;
    expect(expressText).toContain('isPaid(payment)');
    expect(expressText).toContain('process.env.ZKPAY_MERCHANT_ID!');
    expect(expressText).not.toContain('destinations');
    expect(expressText).not.toContain("?? ''");

    click('Plain HTML');
    expect(screen.getByRole('main').textContent).toContain(`@zkpay/checkout@${sameRelease}.`);
  });

  it('selects sui-testnet when the account only has an active Sui destination', async () => {
    const world = await signedInOwner();
    const suiAddress = `0x${'5c'.repeat(32)}`;
    const first = world.merchant.destinations[0];
    if (first === undefined) throw new Error('expected starter destination');
    world.merchant.destinations = [
      {
        ...first,
        family: 'sui',
        network: 'sui:testnet',
        livemode: false,
        destination: `sui:testnet:${suiAddress}`,
        status: 'active',
      },
    ];
    openApp(world.api, '/test/developers/quickstart');

    await screen.findByText(/sui-testnet/);
    click('Plain HTML');
    expect(screen.getByRole('main').textContent).toContain(`@zkpay/checkout@${sameRelease}.`);
  });
});
