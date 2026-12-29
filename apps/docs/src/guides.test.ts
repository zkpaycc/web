import fs from 'node:fs';
import path from 'node:path';
import { createRegistryClient, getSnapshot } from '@zkpay/registry';
import { API_ERROR_CODES } from '@zkpay/sdk';
import { resolveNetwork } from '@zkpay/sdk/mint';
import { AGENT_PROMPT } from '@zkpay/site';
import { compileErrors } from '@zkpay/site/samples';
import { describe, expect, it } from 'vitest';
import { CONTENT_DIR, readGuides } from './guides.ts';

/** The API has no such code. It is a reason inside `forbidden`. */
const KNOWN_CODES = Object.values(API_ERROR_CODES).filter((code) => code !== 'key_mode_mismatch');

describe('guides', () => {
  const guides = readGuides();
  const markdownOf = (slug: string): string => guides.find((guide) => guide.slug === slug)?.markdown ?? '';

  it('has every file in the menu exactly once', () => {
    const files = fs.readdirSync(CONTENT_DIR).map((file) => file.replace(/\.md$/, ''));

    expect(guides.map(({ slug }) => slug).sort()).toEqual(files.sort());
  });

  it('knows every error code that the SDK knows', () => {
    const documented = [...markdownOf('errors').matchAll(/^\| `(\w+)` \| \d{3} \|/gm)].map(([, code]) => code);

    expect(new Set(documented).size).toBe(documented.length);
    expect(documented).toEqual(expect.arrayContaining(KNOWN_CODES));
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
