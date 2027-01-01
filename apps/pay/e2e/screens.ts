import { devices, expect, type Locator, type Page } from '@playwright/test';
import type { Messages } from '@zkpay/i18n';
import { NETWORKS } from '@zkpay/registry';
import type { Payment } from '@zkpay/sdk';
import type { MintedId } from '@zkpay/sdk/mint';
import { SUI_DEST } from '../test/chain-fixtures.ts';
import { SEEN, paymentAnswer, settlementAnswer, transferAnswer } from '../test/payment-answer.ts';
import { MERCHANT, SOLANA_DEVNET, SUI_TESTNET, mint } from '../test/payments.ts';
import { mockNetworks, type NetworkOptions } from './network.ts';
import { installSuiWallet, installWallet } from './wallet.ts';

export const WITH_ZKPAY = 'http://127.0.0.1:4273';

const { userAgent, viewport, hasTouch } = devices['iPhone 15'];
export const PHONE = { userAgent, viewport, hasTouch };

export const PAYMENTS = {
  usdc: await mint(),
  eth: await mint({ asset: 'ETH', amount: 8_123_456_789_012_345n }),
  open: await mint({ amount: null }),
  solana: await mint({ network: SOLANA_DEVNET }),
  sui: await mint({ network: SUI_TESTNET }),
};
const { usdc, eth, open, solana, sui } = PAYMENTS;

const DAMAGED_ID = usdc.id.slice(0, -1) + (usdc.id.endsWith('q') ? 'p' : 'q');
const HASH_ON_ETHEREUM = `0x${'cd'.repeat(32)}`;

type Step = (page: Page, messages: Messages) => Promise<void>;

export interface Screen {
  readonly name: string;
  readonly isFirstView: boolean;
  readonly show: Step;
}

interface ScreenSetup extends NetworkOptions {
  readonly path: string;
  readonly hasWallet?: boolean;
  readonly hasProblemSolver?: boolean;
  readonly ready?: (page: Page, messages: Messages) => Locator;
  readonly then?: Step;
}

const address = (page: Page): Locator => page.locator('[data-slot="address-block"]');
const heading = (page: Page): Locator => page.getByRole('heading', { level: 1 });
const alert = (page: Page): Locator => page.getByRole('alert');
const testId = (name: string) => (page: Page): Locator => page.getByTestId(name);

export const button = (page: Page, name: string): Locator => page.getByRole('button', { name, exact: true });
export const shownAddress = (page: Page): Locator => page.locator('[data-slot="address-groups"]');
export const qrCode = (page: Page): Locator => page.locator('[data-slot="qr-image"]');

const expectOpen = (page: Page, title: string): Promise<void> =>
  expect(page.getByRole('dialog', { name: title })).toHaveCSS('opacity', '1');

function screen(name: string, setup: ScreenSetup): Screen {
  const { path, hasWallet = false, hasProblemSolver = false, ready = heading, then, ...network } = setup;
  return {
    name,
    isFirstView: then === undefined,
    show: async (page, messages) => {
      const { pay, ui } = messages;
      if (hasWallet) {
        await installWallet(page, 'TestMask');
        await installSuiWallet(page, 'TestMask', SUI_DEST);
      }
      await mockNetworks(page, network);
      await page.goto(path);
      await expect(ready(page, messages).first()).toBeVisible();
      await expect(button(page, ui.displaySettings.title)).toBeVisible();
      if (hasProblemSolver) await expect(button(page, pay.problem.title)).toBeVisible();
      await then?.(page, messages);
    },
  };
}

const checkout = (name: string, payment: MintedId, setup: Partial<ScreenSetup> = {}): Screen =>
  screen(name, { path: `/p/${payment.id}`, ready: address, hasProblemSolver: true, ...setup });

const registered = (
  name: string,
  payment: MintedId,
  answer: Partial<Payment>,
  ready: ScreenSetup['ready'] = (page) => page.locator('[data-slot="status-card"]'),
): Screen =>
  screen(name, {
    path: `${WITH_ZKPAY}/p/${payment.id}`,
    registered: paymentAnswer(payment, answer),
    hasProblemSolver: true,
    ready,
  });

const lookUp = (text: string): Step => async (page, { pay }) => {
  await page.getByRole('textbox', { name: pay.explorer.field }).fill(text);
  await button(page, pay.explorer.lookUp).click();
  await expect(page.getByTestId('tx-lookup-result')).toBeVisible();
};

const confirmed = (amount: string): Partial<Payment> => ({
  received: { confirmed: amount, pending: '0' },
  transfers: [transferAnswer(amount)],
});

const PAID: Partial<Payment> = {
  status: 'paid',
  settlement_status: 'forwarded',
  redirect_url: 'https://shop.example/orders/2039',
  settlements: [settlementAnswer()],
  ...confirmed('25000000'),
};

export const SCREENS: readonly Screen[] = [
  screen('the checkout that the shop still prepares', { path: '/p/opening' }),
  checkout('the checkout', usdc),
  checkout('the checkout for a long amount', eth),
  checkout('the checkout for any amount', open),
  checkout('the checkout on Solana', solana),
  checkout('the checkout on Sui', sui),
  checkout('the checkout with a wallet', usdc, { hasWallet: true }),
  checkout('the checkout for any amount with a wallet', open, { hasWallet: true }),
  checkout('the checkout after the wallet has sent', usdc, {
    hasWallet: true,
    then: async (page, { pay }) => {
      await button(page, pay.wallet.pay('25.00 USDC', 'TestMask')).click();
      await expect(page.getByRole('heading', { name: pay.wallet.sent('TestMask') })).toBeVisible();
    },
  }),
  checkout('the checkout after Sui has cancelled the payment', sui, {
    hasWallet: true,
    isContractBusy: true,
    then: async (page, { pay }) => {
      await button(page, pay.wallet.pay('25.00 USDC', 'TestMask')).click();
      await expect(page.getByText(pay.wallet.txContractBusyNext)).toBeVisible();
    },
  }),
  checkout('the checkout that cannot reach the network', usdc, { mode: 'silent', ready: alert }),
  checkout('the checkout whose address nobody could compare', usdc, {
    mode: 'silent',
    ready: alert,
    then: async (page, { pay }) => {
      await button(page, pay.address.showAnyway).click();
      await expect(address(page)).toBeVisible();
    },
  }),
  screen('the stop for an address that does not match', {
    path: `/p/${usdc.id}`,
    mode: 'disagreeing',
    ready: alert,
  }),
  screen('the stop for a damaged link', { path: `/p/${DAMAGED_ID}`, ready: alert }),
  checkout('the payment details', usdc, {
    then: async (page, { pay }) => {
      await button(page, pay.details.title).click();
      await expectOpen(page, pay.details.title);
    },
  }),
  checkout('the problem solver', usdc, {
    then: async (page, { pay }) => {
      await button(page, pay.problem.title).click();
      await expectOpen(page, pay.problem.title);
    },
  }),
  checkout('the problem solver with an answer', usdc, {
    transactions: { [HASH_ON_ETHEREUM]: { network: NETWORKS.ETHEREUM, to: usdc.deposit.address } },
    then: async (page, { pay }) => {
      await button(page, pay.problem.title).click();
      await button(page, pay.problem.missing).click();
      await page.getByRole('textbox', { name: pay.problem.hash }).fill(HASH_ON_ETHEREUM);
      await button(page, pay.problem.check).click();
      await expect(page.getByTestId('tx-lookup-result')).toBeVisible();
    },
  }),
  checkout('the choice of a network source', usdc, {
    mode: 'silent',
    ready: alert,
    then: async (page, { pay }) => {
      await button(page, pay.warnings.changeSource).click();
      await expectOpen(page, pay.source.title);
    },
  }),
  checkout('the display settings', usdc, {
    then: async (page, { ui }) => {
      await button(page, ui.displaySettings.title).click();
      await expectOpen(page, ui.displaySettings.title);
    },
  }),

  registered('a payment that the network has seen', usdc, SEEN),
  registered('a payment that is paid', usdc, PAID),
  screen('the receipt', {
    path: `${WITH_ZKPAY}/p/${usdc.id}#view=receipt`,
    registered: paymentAnswer(usdc, PAID),
    ready: (page) => page.locator('[data-receipt-view]'),
  }),
  registered('a payment that is partly paid', usdc, { status: 'partial', ...confirmed('20000000') }),
  registered(
    'the arrivals at a channel address',
    open,
    { kind: 'per_customer', amount: null, status: 'arrivals', ...confirmed('3000000') },
    (page, { pay }) => page.getByRole('heading', { name: pay.arrivals.heading }),
  ),

  screen('the create form', { path: '/new' }),
  screen('the create form with mistakes', {
    path: '/new',
    then: async (page, { pay }) => {
      await page.getByRole('textbox', { name: pay.create.amount }).fill('1,5');
      await button(page, pay.create.submit).click();
      await expect(alert(page).first()).toBeVisible();
    },
  }),
  screen('a new payment link', {
    path: '/new',
    then: async (page, { pay }) => {
      await page.getByRole('textbox', { name: pay.create.address }).fill(MERCHANT);
      await button(page, pay.create.submit).click();
      await expect(page.getByRole('heading', { name: pay.create.ready })).toBeVisible();
    },
  }),

  screen('the explorer', { path: '/x' }),
  screen('the explorer with an answer', {
    path: '/x',
    transactions: { [HASH_ON_ETHEREUM]: { network: NETWORKS.ETHEREUM, to: usdc.deposit.address } },
    then: lookUp(HASH_ON_ETHEREUM),
  }),
  screen('the watch list of a merchant', {
    path: '/x#mode=merchant',
    then: async (page, { pay }) => {
      await page.getByText(pay.watchList.importHeading, { exact: true }).click();
      const list = ['id,label', `${usdc.id},Order 2039`, solana.id, open.id, `${DAMAGED_ID},Broken`].join('\n');
      await page.getByRole('textbox', { name: pay.watchList.importText }).fill(list);
      await button(page, pay.watchList.importNow).click();
      await expect(page.getByRole('link', { name: 'Order 2039' })).toBeVisible();
    },
  }),
  screen('an address in the explorer', { path: `/x/addr/eip155/${usdc.deposit.address}` }),
  screen('a payment record', {
    path: `/x/${usdc.id}#open=anatomy`,
    balance: 25_000_000n,
    ready: testId('explorer-record-anchor-details'),
  }),
  screen('a payment record on Sui', {
    path: `/x/${sui.id}#open=anatomy`,
    balance: 25_000_000n,
    ready: testId('explorer-record-anchor-details'),
  }),
  screen('an exported record', { path: `/x/${usdc.id}#view=export` }),
  screen('the forward page', {
    path: `/x/${usdc.id}#area=forward`,
    balance: 25_000_000n,
    hasWallet: true,
    ready: testId('explorer-forward-asset-actions'),
  }),
  screen('the forward page on Solana', {
    path: `/x/${solana.id}#area=forward`,
    balance: 25_000_000n,
    tokenAccount: String(solana.deposit.extras['depositAta']),
    ready: testId('explorer-forward-recovery-panel'),
  }),
];
