// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { decodeId, type DecodedId } from '@zkpay/core';
import { getSnapshot, type Snapshot } from '@zkpay/registry';
import { createUiStrings, parseExactDecimal } from '@zkpay/i18n';
import { suggestedAmount, UiProvider } from '@zkpay/ui';
import { bytesToHex } from 'viem';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildActiveSnapshot, createEip155FixtureReader } from '../../test/chain-fixtures.ts';
import { PayApp } from '../App.tsx';
import { CreateScreen, type CreateScreenProps } from './CreateScreen.tsx';

const MERCHANT = '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC';
const TOKEN = '0x9999999999999999999999999999999999999999';
const BNB_CHAIN_USDC = '0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d';
const SOLANA_DEVNET = 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1';
const BASE_SEPOLIA = 'eip155:84532';
const BNB_CHAIN_TESTNET = 'eip155:97';
const REGISTERED =
  'Registered. USDC is forwarded automatically once 1.00 is waiting. Smaller amounts wait until more arrives, or until you forward them yourself.';

const fetchFn = vi.fn<typeof fetch>();

function beforeMainnet(): Snapshot {
  const snapshot = structuredClone(getSnapshot());
  const testnets = new Set(snapshot.networks.filter((n) => n.testnet).map((n) => n.caip2));
  for (const deployment of snapshot.schemeDeployments) {
    if (!testnets.has(deployment.caip2)) deployment.status = 'planned';
  }
  return snapshot;
}

function renderCreate(props: Partial<CreateScreenProps> = {}): void {
  render(
    <UiProvider strings={createUiStrings('en')}>
      <CreateScreen
        apiBaseUrl="https://api.zkpay.cc"
        isMirrorFragment={false}
        pipelineOptions={{ readerOverride: createEip155FixtureReader(), fetchFn }}
        snapshotOverride={beforeMainnet()}
        {...props}
      />
    </UiProvider>,
  );
}

function pressCreate(): void {
  fireEvent.change(screen.getByLabelText('Your address'), { target: { value: MERCHANT } });
  fireEvent.click(screen.getByRole('button', { name: 'Create payment link' }));
}

async function createLink(): Promise<void> {
  pressCreate();
  await screen.findByText('Payment link ready');
}

function chooseAnotherToken(address: string): void {
  fireEvent.change(screen.getByLabelText('Asset'), { target: { value: 'custom' } });
  fireEvent.change(screen.getByLabelText(/^Token address/), { target: { value: address } });
}

function shownAddress(): string | undefined {
  return document.querySelector('.zk-address__groups')?.textContent;
}

function createdPayment(): DecodedId {
  const href = screen.getByRole('link', { name: /^Open checkout preview/ }).getAttribute('href');
  return decodeId(href?.replace('/p/', '') ?? '');
}

function chooseNetwork(caip2: string): void {
  fireEvent.change(screen.getByLabelText('Network'), { target: { value: caip2 } });
}

function amountField(): HTMLInputElement {
  return screen.getByLabelText<HTMLInputElement>(/^Amount/);
}

function selectedText(label: string): string | undefined {
  return screen.getByLabelText<HTMLSelectElement>(label).selectedOptions[0]?.text;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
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

    const closed = screen.getByRole<HTMLOptGroupElement>('group', { name: 'Not open' });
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
    fireEvent.change(screen.getByLabelText('Network'), { target: { value: SOLANA_DEVNET } });

    expect(selectedText('Asset')).toBe('USDC');
  });

  it('makes a link from nothing but an address', async () => {
    renderCreate();
    await createLink();

    const { fields, terms } = createdPayment();
    expect(bytesToHex(fields.destination)).toBe(MERCHANT.toLowerCase());
    expect(terms.amount).toBe(10_000_000n);
  });

  it('suggests an amount for dollar coins only', () => {
    renderCreate();
    expect(amountField().value).toBe('10.00');

    chooseNetwork(BNB_CHAIN_TESTNET);
    expect(selectedText('Asset')).toBe('tBNB');
    expect(amountField().value).toBe('');

    chooseNetwork(BASE_SEPOLIA);
    expect(amountField().value).toBe('10.00');
  });

  it('keeps the amount that the merchant typed, whatever the coin', () => {
    renderCreate();
    fireEvent.change(amountField(), { target: { value: '0.5' } });
    chooseNetwork(BNB_CHAIN_TESTNET);

    expect(amountField().value).toBe('0.5');
  });

  it('suggests no amount that is too small for our bot', () => {
    const suggested = getSnapshot().assets.filter(({ symbol }) => suggestedAmount(symbol) !== '');

    expect(new Set(suggested.map(({ symbol }) => symbol))).toEqual(new Set(['USDC', 'USDT']));
    for (const { id, symbol, decimals, sweepThreshold } of suggested) {
      expect(parseExactDecimal(suggestedAmount(symbol), decimals), id).toBeGreaterThanOrEqual(BigInt(sweepThreshold));
    }
  });

  it.each([
    ['25.5', 25_500_000n],
    ['', undefined],
  ])('puts the typed amount "%s" into the id in smallest units', async (typed, units) => {
    renderCreate();
    fireEvent.change(screen.getByLabelText(/^Amount/), { target: { value: typed } });
    await createLink();

    expect(createdPayment().terms.amount).toBe(units);
  });

  it('keeps saying which network the link is on when the form changes', async () => {
    renderCreate();
    await createLink();
    fireEvent.change(screen.getByLabelText('Network'), { target: { value: SOLANA_DEVNET } });

    expect(screen.getByRole('button', { name: 'Copy Base Sepolia address' })).toBeDefined();
  });

  it('counts a listed token in its own decimals, whatever the merchant typed', async () => {
    renderCreate({ snapshotOverride: buildActiveSnapshot() });
    fireEvent.change(screen.getByLabelText('Network'), { target: { value: 'eip155:56' } });
    chooseAnotherToken(BNB_CHAIN_USDC);
    fireEvent.change(amountField(), { target: { value: '20' } });
    await createLink();

    expect(createdPayment().terms.amount).toBe(20n * 10n ** 18n);
  });

  it('makes no link when it could not check the address', async () => {
    const reader = { ...createEip155FixtureReader(), call: () => Promise.reject(new Error('timeout')) };
    renderCreate({ pipelineOptions: { readerOverride: reader, fetchFn } });
    pressCreate();

    await screen.findByText(/^Destination could not be verified against Base Sepolia RPC .* No link was created\.$/);
    expect(screen.queryByText('Payment link ready')).toBeNull();
  });

  it('warns about an address that is a contract', async () => {
    const reader = { ...createEip155FixtureReader(), getCode: () => Promise.resolve(new Uint8Array([1])) };
    renderCreate({ pipelineOptions: { readerOverride: reader, fetchFn } });
    await createLink();

    expect(screen.getByText(/^Payments sent on the wrong network to this address/)).toBeDefined();
  });

  it('copies a link that opens the mirror it was made on', async () => {
    const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue();
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    window.history.replaceState(null, '', '/ipfs/cid/#/new');
    renderCreate({ isMirrorFragment: true, apiBaseUrl: null });
    await createLink();
    fireEvent.click(screen.getByRole('button', { name: 'Copy checkout link' }));

    expect(writeText).toHaveBeenCalledWith(
      expect.stringMatching(/^http:\/\/localhost(?::\d+)?\/ipfs\/cid\/#\/p\/zkpay1/),
    );
  });
});

describe('registering a link', () => {
  const register = (): void => {
    fireEvent.click(screen.getByRole('button', { name: 'Register this link' }));
  };

  const findBanner = (text: string | RegExp): Promise<HTMLElement> =>
    screen.findByText(text, { selector: '.zk-banner__body' });

  const expectForwardLink = (): void => {
    expect(screen.queryByRole('button', { name: 'Register this link' })).toBeNull();
    const { href } = screen.getByRole<HTMLAnchorElement>('link', { name: /^forward it yourself in the explorer/ });
    expect(href).toMatch(/\/x\/zkpay1.*area=forward$/);
  };

  beforeEach(() => {
    fetchFn.mockReset().mockResolvedValue(new Response('{}', { status: 201 }));
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('tells zkpay about a link only when the merchant asks for it', async () => {
    renderCreate();
    await createLink();
    expect(screen.getByText(/^Register this link before you send it\./)).toBeDefined();
    expect(fetchFn).not.toHaveBeenCalled();

    register();

    await findBanner(REGISTERED);
    const [url, init] = fetchFn.mock.calls[0] ?? [];
    const body = JSON.parse(init?.body as string) as { id: string; deposit_address: string };
    expect(url).toBe('https://api.zkpay.cc/v2/payments');
    expect(init).toMatchObject({ method: 'POST', headers: { 'content-type': 'application/json' } });
    expect(decodeId(body.id)).toEqual(createdPayment());
    expect(shownAddress()).toBe(body.deposit_address);
    expect(fetchFn).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button', { name: 'Register this link' })).toBeNull();
  });

  it.each([
    [
      'why zkpay refused it',
      () =>
        Promise.resolve(
          Response.json(
            { error: { code: 'network_not_active', message: 'Network "eip155:84532" is not enabled on this server.' } },
            { status: 422 },
          ),
        ),
      'zkpay refused the link: Network "eip155:84532" is not enabled on this server. Wait a minute and try again, or forward the money yourself.',
    ],
    [
      'that no answer came',
      () => Promise.reject(new TypeError('Failed to fetch')),
      'Your browser got no answer from zkpay. Wait a minute and try again, or forward the money yourself.',
    ],
  ])('says %s, and lets the merchant try again', async (_what, answer, message) => {
    let answerAgain: (response: Response) => void = () => undefined;
    fetchFn.mockImplementationOnce(answer).mockReturnValueOnce(
      new Promise((resolve) => {
        answerAgain = resolve;
      }),
    );
    renderCreate();
    await createLink();

    register();
    await findBanner(message);

    register();
    expect(document.querySelector('.zk-banner')).toBeNull();
    answerAgain(new Response('{}', { status: 201 }));
    await findBanner(REGISTERED);
  });

  it('gives up on a server that never answers', async () => {
    const deadline = new AbortController();
    vi.spyOn(AbortSignal, 'timeout').mockReturnValue(deadline.signal);
    fetchFn.mockImplementationOnce(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Timed out', 'TimeoutError'));
          });
        }),
    );
    renderCreate();
    await createLink();
    register();
    deadline.abort();

    await findBanner(/^Your browser got no answer from zkpay\./);
  });

  it('tells a screen reader what happened, and keeps the focus on the link', async () => {
    renderCreate();
    await createLink();
    register();
    const banner = await findBanner(REGISTERED);

    expect(screen.getByRole('status').textContent).toBe(REGISTERED);
    expect(document.activeElement?.contains(banner)).toBe(true);
    expect(document.activeElement).not.toBe(document.body);
  });

  it('is offered for a listed token that the merchant found by its address', async () => {
    renderCreate();
    chooseAnotherToken('0x036cbd53842c5426634e7929541ec2318f3dcf7e');
    await createLink();

    expect(screen.getByRole('button', { name: 'Register this link' })).toBeDefined();
  });

  it('is offered on the hosted page', async () => {
    render(
      <PayApp
        initialPathname="/new"
        initialHash=""
        apiBaseUrl="https://api.zkpay.cc"
        pipelineOptions={{ readerOverride: createEip155FixtureReader(), fetchFn }}
      />,
    );
    await createLink();

    expect(screen.getByRole('button', { name: 'Register this link' })).toBeDefined();
  });

  it('forgets the last registration when a new link is made', async () => {
    renderCreate();
    await createLink();
    register();
    await findBanner(REGISTERED);

    await createLink();

    expect(screen.getByRole('button', { name: 'Register this link' })).toBeDefined();
  });

  it('is not offered on a mirror, which never calls zkpay', async () => {
    renderCreate({ apiBaseUrl: null });
    await createLink();

    expectForwardLink();
  });

  it('is not offered for a coin that our bot does not forward', async () => {
    renderCreate();
    chooseAnotherToken(TOKEN);
    await createLink();

    expectForwardLink();
  });
});
