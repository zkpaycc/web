// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { decodeFunctionData, erc20Abi, type Hex } from 'viem';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { closeBrowser, openApp, signedInOwner, type World } from '../../test/open-app.tsx';
import { CUSTOMER, ownerBlock, paymentWith, transferOf } from '../../test/payments.ts';
import { button, click, fill } from '../../test/page.ts';
import type { Payment } from '../api/types.ts';

const ASKED = '25000000';
const FIRST_HASH = `0x${'1'.padStart(64, '0')}`;
const OTHER_ADDRESS = '0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65';

describe('RefundPanel', () => {
  let world: World;
  let payment: Payment;

  beforeEach(async () => {
    world = await signedInOwner();
    const asked = await paymentWith({ amount: ASKED });
    payment = receiving(asked, '10000000');
    world.merchant.payments = [payment];
  });

  afterEach(closeBrowser);

  function receiving(asked: Payment, amount: string, overrides: Partial<Payment> = {}): Payment {
    return {
      ...asked,
      received: { confirmed: amount, pending: '0' },
      transfers: [transferOf(asked, amount)],
      ...overrides,
    };
  }

  async function openPayment(openForm = true): Promise<HTMLElement> {
    openApp(world.api, `/test/payments/${payment.id}`);
    const panel = await screen.findByRole('region', { name: 'Refund' });
    if (openForm) {
      const opener = within(panel).queryByRole('button', { name: 'Refund this payment' });
      if (opener !== null) fireEvent.click(opener);
    }
    return panel;
  }

  function review(): void {
    fireEvent.click(screen.getByRole('checkbox', { name: 'I checked this address with the customer' }));
    click('Review the refund');
  }

  async function openReview(): Promise<HTMLElement> {
    const panel = await openPayment();
    review();
    return panel;
  }

  function resolutions() {
    return world.api.callsTo('POST', `/v2/payments/${payment.id}/resolution`);
  }

  function savedPayment(): Payment | undefined {
    return world.merchant.payments[0];
  }

  function failNextResolution(): void {
    world.api.failNext('POST', `/v2/payments/${payment.id}/resolution`, 'lost');
  }

  async function sendWithFailedSave(): Promise<void> {
    await openReview();
    failNextResolution();
    click('Send with Test Wallet');
    await screen.findByText(/The refund is sent, but zkpay has not saved it yet. Nothing/);
  }

  it('keeps the refund form closed until the merchant asks for it', async () => {
    const panel = await openPayment(false);

    expect(within(panel).getByRole('button', { name: 'Refund this payment' })).toBeDefined();
    expect(within(panel).queryByRole('button', { name: 'Review the refund' })).toBeNull();

    fireEvent.click(within(panel).getByRole('button', { name: 'Refund this payment' }));
    expect(within(panel).getByRole('button', { name: 'Review the refund' })).toBeDefined();
  });

  it('shows the recipient, the token and the amount before a wallet opens', async () => {
    const panel = await openReview();

    expect(panel.textContent).toContain('10.00 USDC on Base Sepolia');
    expect(within(panel).getByText('To this address')).toBeDefined();
    expect(panel.textContent.replaceAll(/\s/g, '')).toContain(CUSTOMER);
    expect(world.owner.sent).toEqual([]);
  });

  it('sends what was shown, and saves the hash with the payment', async () => {
    await openReview();

    click('Send with Test Wallet');

    await screen.findByText('You paid this customer back.');
    const [sent] = world.owner.sent;
    const call = decodeFunctionData({ abi: erc20Abi, data: sent?.data as Hex });
    expect(world.owner.sent).toHaveLength(1);
    expect(world.owner.chainId).toBe(84532);
    expect(payment.asset.toLowerCase()).toContain(sent?.to.toLowerCase());
    expect(call).toMatchObject({ functionName: 'transfer', args: [CUSTOMER, 10000000n] });
    expect(savedPayment()?.owner).toMatchObject({
      resolution: 'refunded',
      refund_tx_hash: FIRST_HASH,
    });
  });

  it('sends once when the button is clicked twice', async () => {
    await openReview();
    const send = button('Send with Test Wallet');

    fireEvent.click(send);
    fireEvent.click(send);

    await screen.findByText('You paid this customer back.');
    expect(world.owner.sent).toHaveLength(1);
  });

  it('offers no second send when zkpay did not save the first one', async () => {
    await sendWithFailedSave();

    expect(screen.queryByRole('button', { name: /^Send with/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Review the refund' })).toBeNull();
  });

  it('still knows the refund after the page is loaded again, and only saves it', async () => {
    await sendWithFailedSave();

    const panel = await openPayment();
    expect(panel.textContent).toContain(FIRST_HASH);
    expect(screen.queryByRole('button', { name: 'Review the refund' })).toBeNull();
    click('Save it again');

    await screen.findByText('You paid this customer back.');
    expect(world.owner.sent).toHaveLength(1);
    expect(savedPayment()?.owner?.refund_tx_hash).toBe(FIRST_HASH);
  });

  it('can send again after the wallet declined, and says that nothing was sent', async () => {
    const panel = await openReview();
    world.owner.isDeclining = true;
    click('Send with Test Wallet');

    await within(panel).findByText('You declined it in your wallet. Nothing was sent.');
    expect(resolutions()).toHaveLength(0);

    world.owner.isDeclining = false;
    click('Send with Test Wallet');
    await screen.findByText('You paid this customer back.');
    expect(world.owner.sent).toHaveLength(1);
  });

  it('asks to look into the wallet when the page was closed before the wallet answered', async () => {
    await openReview();
    world.owner.isSilent = true;
    click('Send with Test Wallet');
    await waitFor(() => {
      expect(world.owner.sent).toHaveLength(1);
    });

    const panel = await openPayment();

    expect(panel.textContent).toContain('This page asked your wallet to send 10.00 USDC');
    expect(screen.queryByRole('button', { name: /Review|Send with/ })).toBeNull();
    expect(button('Start again').disabled).toBe(true);
    fireEvent.click(screen.getByRole('checkbox', { name: 'I looked in my wallet, and nothing was sent' }));
    click('Start again');
    expect(button('Review the refund')).toBeDefined();
  });

  it('sends nothing when the browser can not keep a note of it', async () => {
    const panel = await openReview();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    });

    click('Send with Test Wallet');

    await within(panel).findByText(/can't keep a note of the refund, so nothing was sent/);
    expect(world.owner.sent).toEqual([]);
  });

  it('stops offering the refund when another tab has started it', async () => {
    await openReview();
    localStorage.setItem(
      `zkpay.refund.${payment.id}`,
      JSON.stringify({
        network: payment.network,
        asset: payment.asset,
        amount: '10000000',
        to: CUSTOMER,
        txHash: FIRST_HASH,
      }),
    );

    fireEvent(window, new StorageEvent('storage'));

    await screen.findByText(/The refund is sent, but zkpay has not saved it yet/);
    expect(screen.queryByRole('button', { name: /^Send with/ })).toBeNull();
  });

  it('sends nothing when somebody else has already paid the customer back', async () => {
    const panel = await openReview();
    world.merchant.payments = [{ ...payment, owner: ownerBlock({ resolution: 'refunded' }) }];

    click('Send with Test Wallet');

    await within(panel).findByText('This payment is already refunded. Reload the page.');
    expect(world.owner.sent).toEqual([]);
  });

  it('refuses an amount above what the transfer brought', async () => {
    const panel = await openPayment();
    fill('Amount', '10.01');

    review();

    expect(panel.textContent).toContain("This transfer brought 10.00 USDC. A refund can't be more.");
    expect(screen.queryByRole('button', { name: /^Send with/ })).toBeNull();
  });

  it('suggests only the excess of an overpaid payment', async () => {
    payment = receiving(payment, '30000000', { status: 'overpaid' });
    world.merchant.payments = [payment];

    const panel = await openReview();

    expect(panel.textContent).toContain('Your wallet will send5.00 USDC on Base Sepolia');
  });

  it('pays back on the network where the money arrived', async () => {
    const arrived = transferOf(payment, '7000000000000000', {
      match: 'wrong_network',
      network: 'eip155:97',
      asset: 'eip155:97/slip44:714',
    });
    payment = { ...payment, transfers: [arrived], status: 'wrong_network' };
    world.merchant.payments = [payment];
    await openReview();

    click('Send with Test Wallet');

    await screen.findByText('You paid this customer back.');
    expect(world.owner.chainId).toBe(97);
    expect(world.owner.sent).toMatchObject([{ to: CUSTOMER, value: '0x18de76816d8000' }]);
  });

  it('starts again from the transfer that the merchant picks', async () => {
    const second = transferOf(payment, '3000000', { from: OTHER_ADDRESS });
    payment = { ...payment, transfers: [...payment.transfers, second] };
    world.merchant.payments = [payment];
    const panel = await openPayment();
    fill('Amount', '1');

    fill('Transfer to pay back', '1');
    review();

    expect(panel.textContent).toContain('Your wallet will send3.00 USDC on Base Sepolia');
    expect(panel.textContent.replaceAll(/\s/g, '')).toContain(OTHER_ADDRESS);
  });

  it('can be changed after the review', async () => {
    await openReview();

    click('Change it');
    fill('Amount', '4');

    expect(button('Review the refund')).toBeDefined();
    expect(screen.queryByRole('button', { name: /^Send with/ })).toBeNull();
  });

  it('needs a new tick after the recipient changes', async () => {
    await openPayment();
    fireEvent.click(screen.getByRole('checkbox', { name: 'I checked this address with the customer' }));

    fill('Send the refund to', OTHER_ADDRESS);

    expect(button('Review the refund').disabled).toBe(true);
  });

  it('takes only a transaction hash of the network', async () => {
    await openPayment();
    click('I sent the refund another way');
    fill('Transaction hash of the refund', OTHER_ADDRESS);

    click('Save the refund');

    expect(screen.getByText(/^This is not a transaction hash of this network/)).toBeDefined();
    expect(resolutions()).toEqual([]);
  });

  it('saves the hash of a refund that was sent from another wallet', async () => {
    await openPayment();
    click('I sent the refund another way');
    fill('Transaction hash of the refund', FIRST_HASH);

    click('Save the refund');

    await screen.findByText('You paid this customer back.');
    expect(world.owner.sent).toEqual([]);
    expect(resolutions()).toMatchObject([
      { body: { resolution: 'refunded', refund_tx_hash: FIRST_HASH } },
    ]);
  });
});
