// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { decodeId, type Eip155Reader } from '@zkpay/core';
import { getSnapshot, type Snapshot } from '@zkpay/registry';
import { createUiStrings } from '@zkpay/i18n';
import { UiProvider } from '@zkpay/ui';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildActiveSnapshot } from '../../test/chain-fixtures.ts';
import { CreateScreen, type CreateScreenProps } from './CreateScreen.tsx';

const MERCHANT = '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC';
const TOKEN = '0x9999999999999999999999999999999999999999';

const reader: Eip155Reader = {
  getCode: () => Promise.resolve(new Uint8Array(0)),
  getBalance: () => Promise.resolve(0n),
  call: () => Promise.resolve(Uint8Array.of(1)),
};

function beforeMainnet(): Snapshot {
  const snapshot = structuredClone(getSnapshot());
  const testnets = new Set(snapshot.networks.filter((n) => n.testnet).map((n) => n.caip2));
  snapshot.schemeDeployments = snapshot.schemeDeployments.filter((d) => testnets.has(d.caip2));
  return snapshot;
}

function renderCreate(props: Partial<CreateScreenProps> = {}): void {
  render(
    <UiProvider strings={createUiStrings('en')}>
      <CreateScreen
        apiBaseUrl="https://api.zkpay.cc"
        isMirrorFragment={false}
        onNavigate={vi.fn()}
        readerOverride={reader}
        snapshotOverride={beforeMainnet()}
        {...props}
      />
    </UiProvider>,
  );
}

async function createLink(): Promise<void> {
  fireEvent.change(screen.getByLabelText('Your address'), { target: { value: MERCHANT } });
  fireEvent.click(screen.getByRole('button', { name: 'Create payment link' }));
  await screen.findByText('Payment link ready');
}

function selectedText(label: string): string | undefined {
  return screen.getByLabelText<HTMLSelectElement>(label).selectedOptions[0]?.text;
}

afterEach(() => {
  cleanup();
});

describe('the create tool', () => {
  it.each([
    ['Base Sepolia (test network)', beforeMainnet()],
    ['Base', buildActiveSnapshot()],
  ])('starts with USDC on %s, the first Base network that is open', (network, snapshotOverride) => {
    renderCreate({ snapshotOverride });

    expect(selectedText('Network')).toBe(network);
    expect(selectedText('Asset')).toBe('USDC');
  });

  it('shows the networks that are not open, but nobody can pick one', () => {
    renderCreate();

    const closed = screen.getByRole<HTMLOptGroupElement>('group', { name: 'Not open yet' });
    expect(closed.disabled).toBe(true);
    expect(within(closed).getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Ethereum',
      'BNB Smart Chain',
      'Base',
      'Solana',
      'Sui',
    ]);
  });

  it('picks USDC again after a change of network', () => {
    renderCreate();
    fireEvent.change(screen.getByLabelText('Asset'), { target: { value: 'custom' } });
    fireEvent.change(screen.getByLabelText('Network'), { target: { value: 'sui:testnet' } });

    expect(selectedText('Asset')).toBe('USDC');
  });

  it('makes a link from nothing but an address', async () => {
    const onNavigate = vi.fn();
    renderCreate({ onNavigate });
    await createLink();
    fireEvent.click(screen.getByRole('button', { name: 'Open checkout preview' }));

    const { terms } = decodeId((onNavigate.mock.calls[0]?.[0] as string).replace('/p/', ''));
    expect(terms.amount).toBe(25_000_000n);
  });
});

describe('registering a link', () => {
  const fetchFn = vi.fn<typeof fetch>();
  const register = (): void => {
    fireEvent.click(screen.getByRole('button', { name: 'Register this link' }));
  };

  beforeEach(() => {
    fetchFn.mockReset().mockResolvedValue(new Response('{}', { status: 201 }));
  });

  it('tells zkpay about a link only when the merchant asks for it', async () => {
    renderCreate({ fetchFn });
    await createLink();
    expect(screen.getByText(/Our bot doesn't know about this link/)).toBeDefined();
    expect(fetchFn).not.toHaveBeenCalled();

    register();

    await screen.findByText('Registered. Our bot forwards the money to you once 1.00 USDC is waiting.');
    const [url, init] = fetchFn.mock.calls[0] ?? [];
    const body = JSON.parse(init?.body as string) as { id: string; deposit_address: string };
    expect(url).toBe('https://api.zkpay.cc/v2/payments');
    expect(init?.method).toBe('POST');
    expect(decodeId(body.id).terms.amount).toBe(25_000_000n);
    expect(body.deposit_address).toMatch(/^0x[0-9a-fA-F]{40}$/);
    expect(fetchFn).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button', { name: 'Register this link' })).toBeNull();
  });

  it.each([
    [
      'the reason when zkpay refuses it',
      () =>
        Promise.resolve(
          Response.json({ error: { code: 'rate_limited', message: 'Too many requests.' } }, { status: 429 }),
        ),
      'Too many requests.',
    ],
    [
      'that zkpay did not answer',
      () => Promise.reject(new TypeError('Failed to fetch')),
      'zkpay did not answer. Try again, or forward the money yourself.',
    ],
    [
      'the status of an answer that is not JSON',
      () => Promise.resolve(new Response('<html>', { status: 502 })),
      'zkpay answered with status 502. Try again, or forward the money yourself.',
    ],
  ])('says %s, and lets the merchant try again', async (_what, answer, message) => {
    fetchFn.mockImplementationOnce(answer);
    renderCreate({ fetchFn });
    await createLink();

    register();
    await screen.findByText(message);

    register();
    await screen.findByText(/^Registered\./);
    expect(screen.queryByText(message)).toBeNull();
  });

  it('forgets the last registration when a new link is made', async () => {
    renderCreate({ fetchFn });
    await createLink();
    register();
    await screen.findByText(/^Registered\./);

    fireEvent.click(screen.getByRole('button', { name: 'Create payment link' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Register this link' })).toBeDefined();
    });
  });

  it('is not offered on a mirror, which never calls zkpay', async () => {
    renderCreate({ apiBaseUrl: null, fetchFn });
    await createLink();

    expect(screen.queryByRole('button', { name: 'Register this link' })).toBeNull();
    expect(screen.getByText(/forward it yourself in the explorer/)).toBeDefined();
  });

  it('is not offered for a coin that our bot does not forward', async () => {
    renderCreate({ fetchFn });
    fireEvent.change(screen.getByLabelText('Asset'), { target: { value: 'custom' } });
    fireEvent.change(screen.getByLabelText(/^Token address/), { target: { value: TOKEN } });
    await createLink();

    expect(screen.queryByRole('button', { name: 'Register this link' })).toBeNull();
    expect(screen.getByText(/forward it yourself in the explorer/)).toBeDefined();
  });
});
