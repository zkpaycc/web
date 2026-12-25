import { expect, test } from '@playwright/test';
import { getE2eGoldenIds, installLocalFirstNetwork } from './fixtures.ts';

test('a long dialog keeps its close button in view when the payer scrolls to its end', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  const { evmBaseUsdc } = await getE2eGoldenIds();
  await installLocalFirstNetwork(page, { evmDepositAddress: evmBaseUsdc.deposit.address });
  await page.goto(`/p/${evmBaseUsdc.id}`);
  await page.getByRole('button', { name: 'Payment details' }).click();
  const dialog = page.getByRole('dialog');

  await dialog.evaluate((node) => {
    node.scrollTo(0, node.scrollHeight);
  });

  await expect(dialog.getByRole('button', { name: 'Close' })).toBeInViewport();
});

test.describe('TEST-07 & PAY-10: Checkout wallet rail, RPC failure, mismatch stop, QR fallback, and Problem Solver', () => {
  test('pays EVM USDC via injected EIP-6963 test wallet with ZERO approvals or off-chain signature calls (D-71)', async ({
    page,
  }) => {
    const ids = await getE2eGoldenIds();
    const net = await installLocalFirstNetwork(page, {
      evmDepositAddress: ids.evmBaseUsdc.deposit.address,
    });

    await page.addInitScript(() => {
      const calls: Array<{ method: string; params: unknown }> = [];
      (window as unknown as { __zkWalletCalls: typeof calls }).__zkWalletCalls = calls;
      const provider = {
        request: ({ method, params }: { method: string; params?: unknown }) => {
          calls.push({ method, params });
          if (method === 'eth_requestAccounts' || method === 'eth_accounts') {
            return Promise.resolve(['0x70997970C51812dc3A010C7d01b50e0d17dc79C8']);
          }
          if (method === 'eth_chainId') {
            return Promise.resolve('0x2105');
          }
          if (method === 'wallet_switchEthereumChain') {
            return Promise.resolve(null);
          }
          if (method === 'eth_sendTransaction') {
            return Promise.resolve(
              '0x1111111111111111111111111111111111111111111111111111111111111111',
            );
          }
          return Promise.resolve(null);
        },
      };
      const announce = (): void => {
        window.dispatchEvent(
          new CustomEvent('eip6963:announceProvider', {
            detail: {
              info: { uuid: 'zkpay-e2e-wallet', name: 'TestMask', icon: '', rdns: 'test.mask' },
              provider,
            },
          }),
        );
      };
      window.addEventListener('eip6963:requestProvider', announce);
      announce();
    });

    await page.goto(`/p/${ids.evmBaseUsdc.id}`);
    const payBtn = page.getByRole('button', { name: 'Pay 25.00 USDC with TestMask' });
    await expect(payBtn).toBeVisible();
    await payBtn.click();
    await expect(page.getByText(/Transfer sent:/)).toBeVisible();

    const calls = await page.evaluate(
      () =>
        (window as unknown as { __zkWalletCalls: Array<{ method: string; params: unknown }> })
          .__zkWalletCalls,
    );

    const forbidden = calls.filter((c) =>
      /^(?:eth_sign|personal_sign|eth_signTypedData)/i.test(c.method),
    );
    expect(forbidden).toEqual([]);

    const sendCall = calls.find((c) => c.method === 'eth_sendTransaction');
    expect(sendCall).toBeDefined();
    const txParam = (sendCall?.params as Array<{ data?: string }> | undefined)?.[0];
    // ERC-20 transfer(address,uint256) selector = 0xa9059cbb (NEVER approve 0x095ea7b3)
    expect(txParam?.data?.startsWith('0xa9059cbb')).toBe(true);
    expect(txParam?.data?.toLowerCase()).toContain(
      ids.evmBaseUsdc.deposit.address.slice(2).toLowerCase(),
    );

    // QR card is always visible on desktop alongside wallet pay: verify ECC M -> H address-only fallback toggle
    const qrCard = page.locator('.zk-qr-card');
    await expect(qrCard).toHaveAttribute('data-qr-ecc', 'M');
    await page.getByRole('button', { name: /Show address-only QR/ }).click();
    await expect(qrCard).toHaveAttribute('data-qr-ecc', 'H');

    net.assertZeroZkpayRequests();
  });

  test('degrades gracefully when all EVM RPCs fail and stops on disagreeing factory RPC', async ({
    page,
  }) => {
    const ids = await getE2eGoldenIds();

    // 1. All RPCs down
    await installLocalFirstNetwork(page, {
      evmDepositAddress: ids.evmBaseUsdc.deposit.address,
      mode: 'all-down',
    });
    await page.goto(`/p/${ids.evmBaseUsdc.id}`);
    await expect(page.getByText(/Can't reach the Base network right now/)).toBeVisible();
    await expect(page.getByText('Send 25.00 USDC')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Show the address anyway' })).toBeVisible();

    await page.getByRole('button', { name: 'Change network source' }).click();
    await expect(page.getByText('Network source for Base')).toBeVisible();

    // 2. Disagreeing factory RPC stops the page completely
    await page.unrouteAll();
    await installLocalFirstNetwork(page, {
      evmDepositAddress: ids.evmBaseUsdc.deposit.address,
      mode: 'evm-factory-mismatch',
    });
    await page.goto(`/p/${ids.evmBaseUsdc.id}`);
    const alert = page.getByRole('alert');
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(/address mismatch/i);
    await expect(alert).toContainText('mainnet.base.org');
    await expect(alert).toContainText('base-rpc.publicnode.com');
    await expect(page.locator('[data-pay-control]')).toHaveCount(0);
  });

  test('Problem Solver & TxID lookup explains txs on another network, that failed, or without a payment, and navigates to /x/<id>', async ({
    page,
  }) => {
    const ids = await getE2eGoldenIds();
    const wrongNetTx = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
    const failedTx = '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
    const wrongAddrTx = '0xcccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc';

    const net = await installLocalFirstNetwork(page, {
      evmDepositAddress: ids.evmBaseUsdc.deposit.address,
      txMock: {
        [wrongNetTx]: { networkHostIncludes: 'ethereum-rpc', kind: 'wrong_network' },
        [failedTx]: { networkHostIncludes: 'base', kind: 'failed' },
        [wrongAddrTx]: { networkHostIncludes: 'base', kind: 'wrong_address' },
      },
    });

    await page.goto(`/p/${ids.evmBaseUsdc.id}`);
    await expect(page.getByText('Contract verified')).toBeVisible();

    await page.getByRole('button', { name: 'Problem?' }).click();
    await expect(page.getByRole('heading', { name: 'Problem with your payment?' })).toBeVisible();
    await page.getByRole('button', { name: 'I sent it, but nothing shows' }).click();

    const txInput = page.getByLabel('Transaction hash (TxID)');
    const checkBtn = page.getByRole('button', { name: 'Check transaction' });

    // 1. Wrong-network tx
    await txInput.fill(wrongNetTx);
    await checkBtn.click();
    const resultBox = page.getByTestId('tx-lookup-result');
    await expect(resultBox).toHaveAttribute('data-tx-status', 'wrong_network');
    await expect(resultBox).toContainText('Sent on Ethereum instead of Base');

    // 2. Failed tx
    await txInput.fill(failedTx);
    await checkBtn.click();
    await expect(resultBox).toHaveAttribute('data-tx-status', 'failed');
    await expect(resultBox).toContainText('it moved no money');

    // 3. Tx that pays another address
    await txInput.fill(wrongAddrTx);
    await checkBtn.click();
    await expect(resultBox).toHaveAttribute('data-tx-status', 'not_seen');
    await expect(resultBox).toContainText(`no money in it going to the payment address ${ids.evmBaseUsdc.deposit.address}`);

    // 4. One-click recovery link to /x/<id>
    await page.getByRole('link', { name: 'Open read-only record (/x)' }).click();
    await expect(page).toHaveURL(new RegExp(`/x/${ids.evmBaseUsdc.id}$`));
    await expect(page.getByRole('heading', { name: 'Payment Record' })).toBeVisible();

    net.assertZeroZkpayRequests();
  });
});
