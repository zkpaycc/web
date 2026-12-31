import fs from 'node:fs';
import path from 'node:path';
import { createRegistryClient, getSnapshot } from '@zkpay/registry';
import { formatAssetAmount } from '@zkpay/sdk';
import { resolveNetwork } from '@zkpay/sdk/mint';
import { AGENT_PROMPT } from '@zkpay/site';
import { compileErrors } from '@zkpay/site/samples';
import { CHECKOUT_VERSION, RECOVER_CLI } from '@zkpay/ui/lib/sdk-release';
import { describe, expect, it } from 'vitest';
import { knownValues } from './generated-api.ts';
import { CONTENT_DIR, expandGuideTokens, readGuides } from './guides.ts';

function firstCells(markdown: string): string[] {
  return [...markdown.matchAll(/^\| `([\w.]+)` \|/gm)].map(([, cell = '']) => cell);
}

describe('guides', () => {
  const guides = readGuides();
  const markdownOf = (slug: string): string => guides.find((guide) => guide.slug === slug)?.markdown ?? '';

  it('has every file in the menu exactly once', () => {
    const files = fs.readdirSync(CONTENT_DIR).map((file) => file.replace(/\.md$/, ''));

    expect(guides.map(({ slug }) => slug).sort()).toEqual(files.sort());
  });

  it('explains every error code, warning and event type of the API', () => {
    expect(firstCells(markdownOf('errors')).sort()).toEqual(knownValues('ApiErrorBodyDto', 'code').sort());
    expect(firstCells(markdownOf('api-basics'))).toEqual(
      expect.arrayContaining(knownValues('PaymentWarningDto', 'code')),
    );
    expect(firstCells(markdownOf('webhooks'))).toEqual(
      expect.arrayContaining(knownValues('PaymentWebhookEnvelopeDto', 'type')),
    );
  });

  it('shows the price that its first example prints', () => {
    const price = formatAssetAmount('25000000', 'base-sepolia', 'USDC');

    expect(markdownOf('amounts')).toContain(`That prints \`25000000 ${price}\`.`);
  });

  it('loads the version of the checkout that the examples are compiled with', () => {
    const versions = guides.flatMap(({ markdown }) =>
      [...markdown.matchAll(/unpkg\.com\/@zkpay\/checkout@([^/]+)\//g)].map(([, version]) => version),
    );

    expect(versions.length).toBeGreaterThan(0);
    expect(new Set(versions)).toEqual(new Set([CHECKOUT_VERSION]));
  });

  it('gives the same recovery command as the other pages', () => {
    const commands = guides.flatMap(({ markdown }) => markdown.match(/npx zkpay-recover@[\d.]+/g) ?? []);

    expect(commands.length).toBeGreaterThan(0);
    expect(new Set(commands)).toEqual(new Set([RECOVER_CLI]));
  });

  it('expands every template token and keeps raw guide files free of hardcoded versions', () => {
    for (const { slug, markdown } of guides) {
      expect(markdown, slug).not.toMatch(/\{\{[A-Z0-9_]+\}\}/);
    }
    expect(() => expandGuideTokens('{{UNKNOWN_TOKEN}}', 'test')).toThrow(/UNKNOWN_TOKEN/);

    for (const file of fs.readdirSync(CONTENT_DIR)) {
      const raw = fs.readFileSync(path.join(CONTENT_DIR, file), 'utf8');
      expect(raw, file).not.toMatch(/unpkg\.com\/@zkpay\/checkout@/);
      expect(raw, file).not.toMatch(/npx zkpay-recover@/);
    }
  });

  it('gives coding agents the prompt that every zkpay site gives them', () => {
    expect(markdownOf('agents')).toContain(AGENT_PROMPT);
  });

  it('lists every coin with the decimals and the minimum that the registry has', () => {
    const { networks, assets } = getSnapshot();
    const registry = createRegistryClient(getSnapshot());
    const documented = [
      ...markdownOf('amounts').matchAll(/^\| ([^|]+) \| `([a-z-]+)` \| (\w+) \| (\d+) \| ([\d.]+) \|$/gm),
    ].map(([, name = '', slug = '', symbol, decimals, minimum]) => {
      const { caip2 } = resolveNetwork(registry, slug);
      return [caip2, name, symbol, Number(decimals), Number(minimum)].join(' ');
    });

    const inRegistry = networks
      .filter(({ family }) => ['eip155', 'solana', 'sui'].includes(family))
      .flatMap(({ caip2, name }) =>
        assets
          .filter((asset) => asset.network === caip2)
          .map(({ symbol, decimals, sweepThreshold }) =>
            [caip2, name, symbol, decimals, Number(sweepThreshold) / 10 ** decimals].join(' '),
          ),
      );
    expect(documented.sort()).toEqual(inRegistry.sort());
  });

  it('writes every amount as whole numbers of the smallest unit', () => {
    const shAmounts = guides.flatMap(({ markdown }) =>
      [...markdown.matchAll(/```sh\n([\s\S]*?)```/g)].flatMap(([, code = '']) =>
        [...code.matchAll(/"?amount"?: (.+?),?$/gm)].map((match) => match[1] ?? ''),
      ),
    );
    const tsAmounts = guides.flatMap(({ markdown }) =>
      [...markdown.matchAll(/```ts\n([\s\S]*?)```/g)].flatMap(([, code = '']) =>
        [...code.matchAll(/\bamount: ('[^']*'|\d[\d._]*)/g)].map((match) => match[1] ?? ''),
      ),
    );
    const amounts = [...shAmounts, ...tsAmounts];
    expect(amounts.length).toBeGreaterThan(0);
    expect(amounts.filter((amount) => !/^(['"])[1-9]\d*\1$/.test(amount))).toEqual([]);
  });

  it('sends valid JSON in every curl example', () => {
    const bodies = guides.flatMap(({ markdown }) =>
      [...markdown.matchAll(/-d '([^']+)'/g)].map((match) => match[1] ?? ''),
    );
    expect(bodies.length).toBeGreaterThan(0);
    for (const body of bodies) {
      expect(() => JSON.parse(body) as unknown).not.toThrow();
    }
  });

  it('has only TypeScript examples that compile against the installed SDK', { timeout: 60_000 }, () => {
    const examples = new Map(
      guides.flatMap((guide) =>
        [...guide.markdown.matchAll(/```ts\n([\s\S]*?)```/g)].map(
          (match, index) =>
            [path.join(CONTENT_DIR, `${guide.slug}-${String(index + 1)}.ts`), match[1] ?? ''] as const,
        ),
      ),
    );
    expect(examples.size).toBeGreaterThan(0);
    expect(compileErrors(examples)).toEqual([]);

    const usesRemovedField = new Map([
      [path.join(CONTENT_DIR, 'broken.ts'), "import { createZkpay } from '@zkpay/sdk';\ncreateZkpay({ gone: 1 });"],
    ]);
    expect(compileErrors(usesRemovedField)).not.toEqual([]);
  });
});
