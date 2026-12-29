import { describe, expect, it } from 'vitest';
import { DESCRIPTION } from '../packages/site/src/agents.ts';
import { checkText, scanWording } from './check-wording.ts';
import { readFile } from './repo.ts';
import { THIS_REPO, repoWith } from './test-repo.ts';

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
    'No outside firm has audited the contracts.',
    'Have the contracts been audited?',
    'Read `payment.settlements` or `settlement_status`.',
    '```ts\nconst settlements = payment.settlements;\n```',
  ])('accepts "%s"', (text) => {
    expect(checkText('page.md', text)).toEqual([]);
  });

  it('finds a phrase that wraps, and names the line where it starts', () => {
    const page = '<p>\n  Your customer pays, and zkpay\n  takes 0.5%.\n</p>';

    expect(checkText('Page.tsx', page)).toEqual([
      { file: 'Page.tsx', line: 2, message: '"zkpay takes": say that the contract moves the money' },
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
    expect(scanWording(THIS_REPO)).toEqual([]);
  });

  it('names the file and the line of what it finds, and skips the tests', () => {
    const root = repoWith({
      'README.md': '# Shop\n\nzkpay takes 0.5%\n',
      'apps/shop/index.html': '<title>Payouts</title>\n',
      'apps/shop/src/Page.tsx': 'const page = (\n  <h1>Payouts</h1>\n);\n',
      'apps/shop/src/Page.test.tsx': "it('shows Payouts', () => {});\n",
      'apps/shop/e2e/page.spec.ts': "test('shows Payouts', () => {});\n",
      'packages/kit/src/kit.css': '/* small \u2014 and dark */\n',
    });

    expect(scanWording(root).map(({ file, line }) => [file, line])).toEqual([
      ['README.md', 3],
      ['apps/shop/index.html', 1],
      ['apps/shop/src/Page.tsx', 2],
      ['packages/kit/src/kit.css', 1],
    ]);
  });
});

describe('what zkpay is', () => {
  it.each([
    'README.md',
    'apps/dashboard/index.html',
    'apps/pay/index.html',
    'apps/pay/src/og-metadata.ts',
  ])('%s says it in the agreed words', (file) => {
    expect(readFile(THIS_REPO, file)).toContain(DESCRIPTION);
  });
});
