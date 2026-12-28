import { expect, type Page } from '@playwright/test';
import { schemeConstants } from '@zkpay/sdk/evm';
import { test } from '@zkpay/ui/browser-checks';
import { decodeBase58, decodeSolanaTransaction } from '@zkpay/wallets';
import { encodeAbiParameters, pad, toEventSelector, zeroAddress, type Address } from 'viem';
import { SOL_DEST, SOL_PROGRAM_ID, SUI_DEST, SUI_PACKAGE_ID } from '../test/chain-fixtures.ts';
import { paymentAnswer, settlementAnswer, transferAnswer } from '../test/payment-answer.ts';
import { mockNetworks, type NetworkOptions } from './network.ts';
import { PAYMENTS, WITH_ZKPAY, button } from './screens.ts';
import { SENT_HASH, installSolanaWallet, installSuiWallet, installWallet } from './wallet.ts';

const { usdc, eth, solana, sui } = PAYMENTS;
const { factory } = schemeConstants();
const USDC_ON_BASE = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';

async function openCheckout(page: Page, id: string, options: NetworkOptions = {}, base = ''): Promise<void> {
  await mockNetworks(page, options);
  await page.goto(`${base}/p/${id}`);
}

test('an EIP-5792 wallet sends one atomic batch of transfer and sweep without approve or signature', async ({ page }) => {
  const walletCalls = await installWallet(page, 'SmartMask', { atomicCapability: 'supported' });
  await openCheckout(page, usdc.id);

  await button(page, 'Pay 25.00 USDC with SmartMask').click();

  await expect(page.getByRole('heading', { name: 'Sent from SmartMask' })).toBeVisible();
  const calls = await walletCalls();
  const batch = calls.find(({ method }) => method === 'wallet_sendCalls');
  expect(batch).toBeDefined();
  const [params] = batch?.params as [{ readonly atomicRequired: boolean; readonly calls: readonly { readonly to: string; readonly data: string }[] }];
  expect(params.atomicRequired).toBe(true);
  expect(params.calls).toHaveLength(2);
  expect(params.calls[0]?.to.toLowerCase()).toBe(USDC_ON_BASE.toLowerCase());
  expect(params.calls[0]?.data).toMatch(/^0xa9059cbb/);
  expect(params.calls[1]?.to.toLowerCase()).toBe(factory.toLowerCase());
  expect(calls.filter(({ method }) => /sign/i.test(method))).toEqual([]);
});

test('a pre-submission EIP-5792 refusal falls back to a plain ERC-20 transfer', async ({ page }) => {
  const walletCalls = await installWallet(page, 'FallbackMask', {
    atomicCapability: 'supported',
    sendCallsErrorCode: 5700,
  });
  await openCheckout(page, usdc.id);

  await button(page, 'Pay 25.00 USDC with FallbackMask').click();

  await expect(page.getByRole('heading', { name: 'Sent from FallbackMask' })).toBeVisible();
  const calls = await walletCalls();
  expect(calls.some(({ method }) => method === 'wallet_sendCalls')).toBe(true);
  expect(calls.filter(({ method }) => method === 'eth_sendTransaction')).toHaveLength(1);
});

test('a native ETH wallet payment calls factory payNative in a single transaction', async ({ page }) => {
  const walletCalls = await installWallet(page, 'TestMask');
  await openCheckout(page, eth.id);

  await page.getByRole('button', { name: /^Pay .+ ETH with TestMask$/ }).click();

  await expect(page.getByRole('heading', { name: 'Sent from TestMask' })).toBeVisible();
  const calls = await walletCalls();
  const sent = calls.filter(({ method }) => method === 'eth_sendTransaction');
  expect(sent).toHaveLength(1);
  const [tx] = sent[0]?.params as [{ readonly to: string; readonly value: string; readonly data: string }];
  expect(tx.to.toLowerCase()).toBe(factory.toLowerCase());
  expect(BigInt(tx.value)).toBe(8_123_456_789_012_345n);
  expect(tx.data).not.toBe('0x');
  expect(calls.filter(({ method }) => /sign/i.test(method))).toEqual([]);
});

test('receipt merges identical arrival and forward hashes and separates distinct ones', async ({ page }) => {
  const sameHash = `0x${'55'.repeat(32)}`;
  const arrivalHash = `0x${'66'.repeat(32)}`;
  const forwardHash = `0x${'77'.repeat(32)}`;

  const atomicPaid = paymentAnswer(usdc, {
    status: 'paid',
    settlement_status: 'forwarded',
    received: { confirmed: '25000000', pending: '0' },
    transfers: [transferAnswer('25000000', { tx_hash: sameHash })],
    settlements: [settlementAnswer({ tx_hash: sameHash })],
  });
  await openCheckout(page, usdc.id, { registered: atomicPaid }, WITH_ZKPAY);
  await expect(page.getByRole('heading', { level: 1, name: 'Paid in full' })).toBeVisible();
  await expect(page.locator('dt', { hasText: 'Payment and transfer to the recipient' })).toBeVisible();
  await expect(page.locator('dt', { hasText: 'Your transaction' })).toHaveCount(0);

  const splitPaid = paymentAnswer(usdc, {
    status: 'paid',
    settlement_status: 'forwarded',
    received: { confirmed: '25000000', pending: '0' },
    transfers: [transferAnswer('25000000', { tx_hash: arrivalHash })],
    settlements: [settlementAnswer({ tx_hash: forwardHash })],
  });
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await openCheckout(page, usdc.id, { registered: splitPaid }, WITH_ZKPAY);
  await expect(page.getByRole('heading', { level: 1, name: 'Paid in full' })).toBeVisible();
  await expect(page.locator('dt', { hasText: 'Payment and transfer to the recipient' })).toHaveCount(0);
  await expect(page.locator('dt', { hasText: 'Your transaction' })).toBeVisible();
  await expect(page.locator('dt', { hasText: 'Transfer to the recipient' })).toBeVisible();
});

test('offline checkout sees a swept payment via historical Swept logs when deposit balance is zero', async ({ page }) => {
  const sweptData = encodeAbiParameters(
    [{ type: 'bytes32' }, { type: 'uint256' }, { type: 'uint256' }, { type: 'bool' }],
    [`0x${'01'.repeat(32)}`, 24_875_000n, 125_000n, true],
  );
  await openCheckout(page, usdc.id, { balance: 0n, sweptLogs: [{ data: sweptData }] });

  await expect(page.getByRole('heading', { level: 1, name: 'We see your payment: 25.00 USDC' })).toBeVisible();
});

test('problem solver recognizes an atomic factory Received transaction as matched', async ({ page }) => {
  const receivedTopic = toEventSelector('Received(address,address,address,uint256)');
  await openCheckout(page, usdc.id, {
    balance: 0n,
    transactions: {
      [SENT_HASH]: {
        network: 'eip155:8453',
        to: factory,
        logs: [
          {
            address: factory,
            topics: [
              receivedTopic,
              pad(usdc.deposit.address as Address),
              pad(zeroAddress),
              pad(USDC_ON_BASE),
            ],
            data: encodeAbiParameters([{ type: 'uint256' }], [25_000_000n]),
          },
        ],
      },
    },
  });

  await button(page, 'Problem with your payment?').click();
  await button(page, 'I sent it, but nothing shows').click();
  await page.getByRole('textbox', { name: 'Transaction hash (TxID)' }).fill(SENT_HASH);
  await button(page, 'Check transaction').click();

  await expect(page.getByTestId('tx-lookup-result')).toHaveAttribute('data-tx-status', 'matched');
});

test('a Solana integrated wallet signs an atomic pay_token instruction', async ({ page }) => {
  const signedTxs = await installSolanaWallet(page, 'Phantom', SOL_DEST, Array.from(decodeBase58(SOL_DEST)));
  await openCheckout(page, solana.id);

  await button(page, 'Pay 25.00 USDC with Phantom').click();

  await expect(page.getByRole('heading', { name: 'Sent from Phantom' })).toBeVisible();
  const [raw] = await signedTxs();
  expect(raw).toBeDefined();
  const { instructions } = decodeSolanaTransaction(Uint8Array.from(raw ?? []));
  expect(instructions.some(({ programId, data }) => programId === SOL_PROGRAM_ID && data[0] === 3)).toBe(true);
});

test('a Sui integrated wallet executes an atomic deposit::pay transaction', async ({ page }) => {
  const sentTxs = await installSuiWallet(page, 'Slush', SUI_DEST);
  await openCheckout(page, sui.id);

  await button(page, 'Pay 25.00 USDC with Slush').click();

  await expect(page.getByRole('heading', { name: 'Sent from Slush' })).toBeVisible();
  const [sent] = await sentTxs();
  expect(sent?.chain).toBe('sui:mainnet');
  const parsed = JSON.parse(sent?.json ?? '{}') as {
    readonly commands?: readonly { readonly MoveCall?: { readonly package?: string; readonly module?: string; readonly function?: string } }[];
  };
  expect(
    parsed.commands?.some(
      ({ MoveCall }) =>
        MoveCall?.package === SUI_PACKAGE_ID && MoveCall.module === 'deposit' && MoveCall.function === 'pay',
    ),
  ).toBe(true);
});
