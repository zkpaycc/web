import { expect, type Page } from '@playwright/test';
import { schemeConstants } from '@zkpay/sdk/evm';
import { ZkpayInstruction } from '@zkpay/sdk/solana/sweep';
import { test } from '@zkpay/ui/browser-checks';
import { decodeBase58, decodeSolanaTransaction } from '@zkpay/wallets';
import { encodeAbiParameters, pad, toEventSelector, zeroAddress, type Address } from 'viem';
import { SOL_DEST, SUI_DEST, SUI_PACKAGE_ID } from '../test/chain-fixtures.ts';
import { paymentAnswer, settlementAnswer, transferAnswer } from '../test/payment-answer.ts';
import { SOLANA_DEVNET } from '../test/payments.ts';
import { contractOn, mockNetworks, type NetworkOptions } from './network.ts';
import { PAYMENTS, WITH_ZKPAY, button } from './screens.ts';
import { SENT_HASH, installSolanaWallet, installSuiWallet, installWallet, registerLateSuiWallet } from './wallet.ts';

const { usdc, eth, solana, sui } = PAYMENTS;
const { factory } = schemeConstants();
const USDC_ON_BASE = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';

async function openCheckout(page: Page, id: string, options: NetworkOptions = {}, base = ''): Promise<void> {
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await mockNetworks(page, options);
  await page.goto(`${base}/p/${id}`);
}

test('a wallet that can batch calls pays and forwards in one batch, without a signature', async ({ page }) => {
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

test('a wallet that refuses the batch sends a plain transfer instead', async ({ page }) => {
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

test('a payment in ETH is one call to the zkpay contract, without a signature', async ({ page }) => {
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

test('the receipt shows one transaction when the payment and the forward share it, and two when they do not', async ({ page }) => {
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
  await openCheckout(page, usdc.id, { registered: splitPaid }, WITH_ZKPAY);
  await expect(page.getByRole('heading', { level: 1, name: 'Paid in full' })).toBeVisible();
  await expect(page.locator('dt', { hasText: 'Payment and transfer to the recipient' })).toHaveCount(0);
  await expect(page.locator('dt', { hasText: 'Your transaction' })).toBeVisible();
  await expect(page.locator('dt', { hasText: 'Transfer to the recipient' })).toBeVisible();
});

test('without zkpay, checkout sees a forwarded payment and the problem solver matches direct contract payments', async ({
  page,
}) => {
  const sweptData = encodeAbiParameters(
    [{ type: 'bytes32' }, { type: 'uint256' }, { type: 'uint256' }, { type: 'bool' }],
    [`0x${'01'.repeat(32)}`, 24_875_000n, 125_000n, true],
  );
  await openCheckout(page, usdc.id, { balance: 0n, sweptLogs: [{ data: sweptData }] });
  await expect(page.getByRole('heading', { level: 1, name: 'We see your payment: 25.00 USDC' })).toBeVisible();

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

test('a Solana wallet pays USDC through the zkpay program', async ({ page }) => {
  const signedTxs = await installSolanaWallet(page, 'Phantom', SOL_DEST, Array.from(decodeBase58(SOL_DEST)));
  await openCheckout(page, solana.id);

  await button(page, 'Pay 25.00 USDC with Phantom').click();

  await expect(page.getByRole('heading', { name: 'Included on Solana Devnet' })).toBeVisible();
  const [raw] = await signedTxs();
  expect(raw).toBeDefined();
  const { instructions } = decodeSolanaTransaction(Uint8Array.from(raw ?? []));
  const toZkpay = instructions.filter(({ programId }) => programId === contractOn(SOLANA_DEVNET));
  expect(toZkpay.some(({ data }) => data[0] === ZkpayInstruction.PayToken)).toBe(true);
});

test('Sui wallet discovery skips unsupported wallets, accepts late registration, and pays through deposit::pay', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const signOnlyWallet = {
      name: 'SignOnlySui',
      chains: ['sui:testnet'],
      accounts: [],
      features: {
        'standard:connect': { connect: () => Promise.resolve({ accounts: [] }) },
        'sui:signPersonalMessage': { signPersonalMessage: () => Promise.resolve({ signature: 'sig' }) },
      },
    };
    const wrongNetWallet = {
      name: 'MainnetOnlySui',
      chains: ['sui:mainnet'],
      accounts: [],
      features: {
        'standard:connect': { connect: () => Promise.resolve({ accounts: [] }) },
        'sui:signAndExecuteTransaction': {
          signAndExecuteTransaction: () => Promise.resolve({ digest: 'unused' }),
        },
      },
    };
    window.addEventListener('wallet-standard:app-ready', (event) => {
      const { register } = (event as CustomEvent<{ readonly register: (...w: unknown[]) => void }>).detail;
      register(signOnlyWallet, wrongNetWallet);
    });
  });
  await test.step('late registration mounts wallet controls from 0 to 1 and skips unsupported wallets', async () => {
    await openCheckout(page, sui.id);
    await expect(page.getByRole('region', { name: 'Pay with your wallet' })).toHaveCount(0);
    await expect(page.getByText('SignOnlySui')).toHaveCount(0);
    await expect(page.getByText('MainnetOnlySui')).toHaveCount(0);

    const lateSentTxs = await registerLateSuiWallet(page, 'LateSuiWallet', SUI_DEST);
    await expect(button(page, 'Pay 25.00 USDC with LateSuiWallet')).toBeVisible();
    await expect(page.getByText('SignOnlySui')).toHaveCount(0);
    await expect(page.getByText('MainnetOnlySui')).toHaveCount(0);

    await button(page, 'Pay 25.00 USDC with LateSuiWallet').click();
    await expect(page.getByRole('heading', { name: 'Sent from LateSuiWallet' })).toBeVisible();
    const sentList = await lateSentTxs();
    expect(sentList).toHaveLength(1);
    const [sent] = sentList;
    expect(sent?.chain).toBe('sui:testnet');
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

  await test.step('early-registered Sui wallet skips unsupported wallets and pays through deposit::pay', async () => {
    const slushSentTxs = await installSuiWallet(page, 'Slush', SUI_DEST);
    await page.goto('about:blank');
    await openCheckout(page, sui.id);

    await expect(button(page, 'Pay 25.00 USDC with Slush')).toBeVisible();
    await expect(page.getByText('SignOnlySui')).toHaveCount(0);
    await expect(page.getByText('MainnetOnlySui')).toHaveCount(0);

    await button(page, 'Pay 25.00 USDC with Slush').click();
    await expect(page.getByRole('heading', { name: 'Sent from Slush' })).toBeVisible();
    const sentList = await slushSentTxs();
    expect(sentList).toHaveLength(1);
    const [sent] = sentList;
    expect(sent?.chain).toBe('sui:testnet');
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
});

test('EVM wallets render deterministically and remember the last wallet used', async ({ page }) => {
  await installWallet(page, 'ZetaWallet', { rdns: 'com.zeta' });
  await installWallet(page, 'AlphaWallet', { rdns: 'com.alpha' });
  await openCheckout(page, usdc.id);

  const region = page.getByRole('region', { name: 'Pay with your wallet' });
  await expect(region.getByRole('button').first()).toHaveText('Pay 25.00 USDC with AlphaWallet');

  await button(page, 'Pay 25.00 USDC with ZetaWallet').click();
  await expect(page.getByRole('heading', { name: 'Sent from ZetaWallet' })).toBeVisible();

  await page.reload();
  await expect(region.getByRole('button').first()).toHaveText('Pay 25.00 USDC with ZetaWallet');
});
