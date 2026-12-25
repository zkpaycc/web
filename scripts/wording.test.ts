import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, onTestFinished } from 'vitest';
import { DESCRIPTION } from '../packages/site/src/agents.ts';
import { checkText, scanWording } from './check-wording.ts';

const ROOT = path.resolve(import.meta.dirname, '..');

describe('checkText', () => {
  it.each([
    'zkpay takes 0.5% when funds are forwarded',
    'zkpay forwards USDC once 1.00 is waiting',
    'zkpay will forward the money to you',
    'zkpay does not watch or forward it',
    'so zkpay only forwards a payment above a minimum',
    "zkpay's bot sweeps the address",
    'zkpay can charge you later',
    'zkpay never collects more',
    'zkpay moves the money',
    'zkpay processes the transfer',
    'New payout destination address',
    'Forwards (Payouts) ledger',
    'The contract pays out once a day',
    'payment links, webhooks, and settlements.',
    'Settled forwards',
    'zkpay is a payment processor',
    'Is zkpay a payment processor? It is a payment processor.',
    'What it is: is zkpay a payment processor',
    'the payment gateway for crypto',
    'a payments platform',
    'our payment service',
    'a leading payment provider',
    'a platform that enables merchants to take crypto',
    'enabling payments everywhere',
    'our contracts are formally verified',
    'backed by a formal proof',
    'provably safe',
    'We support all tokens',
    'It works for every coin',
    'and for any custom token',
    'on all networks',
    'Our contracts are audited. See the [docs](https://docs.zkpay.cc)',
    'Copy this key now \u2014 it will never be shown again',
    'Enter decimals (0\u201318)',
    'Base \u00b7 USDC',
    'Copy this key now &mdash; it will never be shown again',
  ])('refuses "%s"', (text) => {
    expect(checkText('page.md', text)).toHaveLength(1);
  });

  it.each([
    'zkpay never holds or controls the money',
    'The contract pays zkpay a 0.5% fee when it forwards the money',
    'zkpay sends a webhook when a payment changes',
    'Our bot does not watch or forward it',
    'Is zkpay a payment processor?',
    'Can zkpay take or freeze my money?',
    'The contracts are not audited yet',
    "The contracts haven't been audited yet",
    'The contracts have not yet been audited',
    'Have the contracts been audited?',
    'Read `payment.settlements` or `settlement_status`.',
    '```ts\nconst settlements = payment.settlements;\n```',
  ])('accepts "%s"', (text) => {
    expect(checkText('page.md', text)).toEqual([]);
  });

  it('finds a phrase that wraps, and names the line where it starts', () => {
    const page = '<p>\n  Your customer pays, and zkpay\n  takes 0.5%.\n</p>';

    expect(checkText('Page.tsx', page)).toEqual([
      { file: 'Page.tsx', line: 2, found: '"zkpay takes": say that the contract moves the money' },
    ]);
  });

  it.each([
    '<th>Settlements</th>',
    '<TextField label="Settlements" />',
    'const title = `Settlement ${ref}`;',
    "const message = 'The settlement failed';",
  ])('reads the text in %s', (code) => {
    expect(checkText('Page.tsx', code)).toHaveLength(1);
  });

  it.each([
    'const settlements = payment.settlements;',
    "if (payment.settlement_status === 'settled') return settlement.tx_hash;",
    'for (const settlement of payment.settlements) add(settlement);',
    "import type { Settlement } from '@zkpay/sdk';",
    '<p>The contracts aren&apos;t audited yet.</p>',
  ])('leaves the names in %s alone', (code) => {
    expect(checkText('Page.tsx', code)).toEqual([]);
  });
});

describe('the wording check', () => {
  it('passes on this repo', () => {
    expect(scanWording(ROOT)).toEqual([]);
  });

  it('fails with the file and the line of what it finds, and skips tests and generated files', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wording-'));
    onTestFinished(() => {
      fs.rmSync(root, { recursive: true });
    });
    const files = {
      'README.md': '# Shop\n\nzkpay takes 0.5%\n',
      'apps/shop/index.html': '<title>Payouts</title>\n',
      'apps/shop/src/Page.tsx': 'const page = (\n  <h1>Payouts</h1>\n);\n',
      'apps/shop/src/Page.test.tsx': "it('shows Payouts', () => {});\n",
      'apps/shop/e2e/page.spec.ts': "test('shows Payouts', () => {});\n",
      'apps/shop/dist/index.html': '<h1>Payouts</h1>\n',
      'apps/shop/playwright-report/index.html': '<h1>Payouts</h1>\n',
      'apps/shop/test-results/error.md': 'Payouts\n',
      'packages/kit/src/kit.css': '/* small \u2014 and dark */\n',
      'packages/kit/node_modules/dep/README.md': 'Payouts\n',
    };
    for (const [file, content] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      fs.writeFileSync(path.join(root, file), content);
    }

    const { status, stderr } = spawnSync(
      process.execPath,
      [path.join(ROOT, 'scripts/check-wording.ts')],
      { cwd: root, encoding: 'utf8' },
    );

    expect(stderr.match(/^FAIL \S+/gm)).toEqual([
      'FAIL README.md:3',
      'FAIL apps/shop/index.html:1',
      'FAIL apps/shop/src/Page.tsx:2',
      'FAIL packages/kit/src/kit.css:1',
    ]);
    expect(status).toBe(1);
  });
});

describe('what zkpay is', () => {
  it.each([
    'README.md',
    'apps/dashboard/index.html',
    'apps/pay/index.html',
    'apps/pay/src/og-metadata.ts',
  ])('%s says it in the words of D-200', (file) => {
    expect(fs.readFileSync(path.join(ROOT, file), 'utf8')).toContain(DESCRIPTION);
  });
});
