import { formatExactDecimal, parseExactDecimal } from '@zkpay/i18n';
import { getSnapshot } from '@zkpay/registry';
import { DESCRIPTION, brokenLinks, renderMarkdown, renderSite } from '@zkpay/site';
import { toMarkdown } from '@zkpay/site/to-markdown';
import { describe, expect, it } from 'vitest';
import { readGuides } from '../../docs/src/guides.ts';
import { listMainnets, listNetworkFacts } from './networks.ts';
import { site } from './pages.tsx';

const DAY_MS = 86_400_000;

const files = renderSite(site, '<head><!--page-head--></head><body><!--page-body--></body>');
const pages = [...files.keys()].filter((file) => file.endsWith('.html'));
const registry = getSnapshot();

function read(file: string): string {
  return files.get(file) ?? '';
}

function answerIn(file: string, question: string): string | undefined {
  return read(file)
    .split(`### ${question}\n\n`)[1]
    ?.split(/\n+#{2,3} /)[0]
    ?.trim();
}

describe('the site', () => {
  it.each(pages)('%s has one h1, one main and a description', (file) => {
    expect(read(file).match(/<h1/g)).toHaveLength(1);
    expect(read(file).match(/<main/g)).toHaveLength(1);
    if (file !== '404.html') {
      expect(read(file)).toMatch(/<meta name="description" content="[^"]{40,}/);
    }
  });

  it.each(pages)('%s links to the policies and to help', (file) => {
    for (const path of ['/security', '/support', '/terms', '/privacy']) {
      expect(read(file)).toContain(`<a href="${path}"`);
    }
  });

  it('links only to pages and headings that exist', () => {
    expect(brokenLinks(files)).toEqual([]);
  });

  it('links only to guides that the docs have', () => {
    const guides = ['', '/', '/api', '/llms.txt', ...readGuides().map(({ path }) => path)];
    const linked = [...files.values()].flatMap((text) =>
      [...text.matchAll(/href="https:\/\/docs\.zkpay\.cc([^"#]*)/g)].map(([, path = '']) => path),
    );

    expect(linked.length).toBeGreaterThan(10);
    expect(linked.filter((path) => !guides.includes(path))).toEqual([]);
  });

  it.each(['faq', 'privacy', 'security', 'support', 'terms'])('shows every line of %s.md on its page', (name) => {
    const [, body = ''] = /<body>(.*)<\/body>/s.exec(read(`${name}.html`)) ?? [];
    const shown = toMarkdown(body).split('\n');
    const { opening, text } = renderMarkdown(read(`${name}.md`));
    const written = toMarkdown(`${opening}${text}`).split('\n');

    expect(written.length).toBeGreaterThan(20);
    expect(written.filter((line) => !shown.includes(line))).toEqual([]);
  });

  it('gives one address for all mail', () => {
    const addresses = [...files.values()].flatMap((text) => text.match(/[\w.]+@zkpay\.cc/g) ?? []);

    expect(new Set(addresses)).toEqual(new Set(['support@zkpay.cc']));
  });

  it('says what zkpay is in the same words as everywhere else', () => {
    expect(read('index.html')).toContain(`<meta name="description" content="${DESCRIPTION} `);
    expect(read('index.md')).toContain(DESCRIPTION);
    expect(read('terms.md')).toContain(DESCRIPTION);
  });

  it('has a security.txt that stays valid for most of a year after a deploy', () => {
    const lines = read('.well-known/security.txt').trim().split('\n');
    const expires = lines.find((line) => line.startsWith('Expires: '))?.slice('Expires: '.length) ?? '';
    const daysLeft = (Date.parse(expires) - Date.now()) / DAY_MS;

    expect(lines).toContain('Contact: mailto:support@zkpay.cc');
    expect(lines).toContain('Policy: https://zkpay.cc/security');
    expect(lines).toContain('Canonical: https://zkpay.cc/.well-known/security.txt');
    expect(daysLeft).toBeGreaterThan(300);
    expect(daysLeft).toBeLessThan(365);
  });
});

describe('what the site says about networks', () => {
  const networks = listNetworkFacts();

  it('lists a network under "Open today" only when it is open', () => {
    const [, openToday = '', later = ''] = read('networks.md').split(/^## /m);

    expect(openToday).toMatch(/^Open today/);
    for (const { name, isOpen } of networks) {
      expect(openToday.includes(`| ${name} |`), name).toBe(isOpen);
      expect(later.includes(`| ${name} |`), name).toBe(!isOpen);
    }
  });

  it('has a heading for the status of every network (write one when a network is closed)', () => {
    expect(new Set(registry.schemeDeployments.map(({ status }) => status))).toEqual(new Set(['active', 'planned']));
  });

  it.each(registry.networks)('shows the coins of $name with the minimums of the registry', ({ caip2, name }) => {
    const row = read('networks.md').split('\n').find((line) => line.startsWith(`| ${name} |`)) ?? '';
    const [usdc = '', usdt = '', ownCoin = ''] = row.split('|').slice(2, 5).map((cell) => cell.trim());
    const [ownMinimum = '', ownSymbol = ''] = ownCoin.split(' ');
    const shown = { USDC: usdc, USDT: usdt, [ownSymbol]: ownMinimum };
    const assets = registry.assets.filter(({ network }) => network === caip2);

    for (const { symbol, decimals, sweepThreshold } of assets) {
      expect(parseExactDecimal(shown[symbol] ?? '', decimals), symbol).toBe(BigInt(sweepThreshold));
    }
    for (const symbol of ['USDC', 'USDT'].filter((coin) => !assets.some((asset) => asset.symbol === coin))) {
      expect(shown[symbol]).toBe('No');
    }
  });

  it('is right that the test networks have no USDT', () => {
    const symbols = (isTestnet: boolean): string[] =>
      networks.filter((network) => network.isTestnet === isTestnet).flatMap(({ coins }) => coins.map(({ symbol }) => symbol));

    expect(symbols(true)).not.toContain('USDT');
    expect(symbols(false)).toContain('USDT');
    expect(read('networks.md')).toContain('no USDT');
  });

  it("is right that the dollar coins on BNB Smart Chain are Binance's", () => {
    const contractOf = (coin: string): string | null | undefined =>
      registry.assets.find(({ network, symbol }) => network === 'eip155:56' && symbol === coin)?.contract;

    expect(contractOf('USDC')).toBe('0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d');
    expect(contractOf('USDT')).toBe('0x55d398326f99059fF775485246999027B3197955');
    expect(read('networks.md')).toContain("On BNB Smart Chain, USDC and USDT are Binance's versions of the coins");
  });

  it('names every main network and dollar coin in the answers', () => {
    const answer = answerIn('faq.md', 'Which networks and coins can I use?');

    for (const { name } of networks.filter(({ isTestnet }) => !isTestnet)) {
      expect(answer).toContain(name);
    }
    expect(answer).toContain('USDC, USDT');
  });

  it('is right in these sentences that no main network is open (rewrite each of them when this fails)', () => {
    expect(networks.filter(({ isOpen, isTestnet }) => isOpen && !isTestnet)).toEqual([]);
    expect(read('index.md')).toContain('Testnets are open today. Mainnet is coming soon.');
    expect(read('index.md')).toContain('The testnets are open now, with fewer coins. Mainnet is coming soon.');
    expect(read('index.md')).toContain('## Try it with test money');
    expect(read('index.html')).toContain('Create a test payment');
    expect(read('networks.md')).toContain('Mainnet is coming soon, and only testnets are open today.');
    expect(read('networks.md')).toContain('These are testnets.');
    expect(read('networks.md')).toContain('## Coming soon');
    expect(read('faq.md')).toContain('### Can I take real payments today?\n\nSoon.');
    expect(read('terms.md')).toContain('Only testnets are open today');
  });
});

describe('what the site says about fees', () => {
  it('shows what the contract pays out of 10 USDC', () => {
    expect(read('index.md')).toContain('**Your customer pays 10.00 USDC.**');
    expect(read('index.md')).toContain('**The contract pays you 9.95 USDC,** and zkpay its 0.5% fee of 0.05 USDC');
  });

  it.each(['index.md', 'fees.md'])('says in %s what is left of three payments', (file) => {
    for (const [paid = '', fee = '', received = ''] of [
      ['100.00', '0.50', '99.50'],
      ['1,000.00', '5.00', '995.00'],
      ['10,000.00', '50.00', '9,950.00'],
    ]) {
      expect(read(file)).toContain(
        `When a customer pays ${paid} USDC: You get **${received} USDC** in your wallet. The fee is ${fee} USDC.`,
      );
    }
  });

  it('names the lowest and the highest minimum for USDC', () => {
    const minimums = listMainnets().flatMap(({ name, coins }) =>
      coins
        .filter(({ symbol }) => symbol === 'USDC')
        .map(({ minimum, decimals }) => ({ name, amount: Number(formatExactDecimal(minimum, decimals)) })),
    );
    const amounts = minimums.map(({ amount }) => amount);
    const [, low, lowName, high, highName] =
      /from ([\d.]+) USDC on (\w+) to ([\d.]+) USDC on (\w+)/.exec(read('index.md')) ?? [];

    expect(minimums).toContainEqual({ name: lowName, amount: Number(low) });
    expect(minimums).toContainEqual({ name: highName, amount: Number(high) });
    expect([Number(low), Number(high)]).toEqual([Math.min(...amounts), Math.max(...amounts)]);
  });

  it('shows that a fee is rounded up', () => {
    expect(read('fees.md')).toContain('0.5% of 201 units is 1.005, so the fee is 2 units and you get 199.');
  });
});

describe('the front page', () => {
  it('links to the live demo and has no walls of code', () => {
    expect(read('index.html')).toContain('href="/demo"');
    expect(read('index.html')).not.toContain('<pre');
  });

  it('answers eight questions in the words of the FAQ', () => {
    const questions = (read('index.md').match(/^### .+\?$/gm) ?? []).map((heading) => heading.slice('### '.length));

    expect(questions).toHaveLength(8);
    for (const question of questions) {
      expect(answerIn('index.md', question), question).toBe(answerIn('faq.md', question));
    }
  });

  it('has words for every link and lists the coins of a network in its Markdown copy', () => {
    expect(read('index.md')).not.toContain('[](');
    expect(read('index.md')).toMatch(/^- BNB Smart Chain\s+USDC, USDT, BNB$/m);
  });

  it('has no trace of its pictures in its Markdown copy', () => {
    expect(read('index.md')).not.toMatch(/<(?:svg|path|text|input)|QR code that opens|Kinds of payments|payment\.confirmed/);
  });
});
