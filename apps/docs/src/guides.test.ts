import path from 'node:path';
import { createRegistryClient, getSnapshot, listNetworks } from '@zkpay/registry';
import { resolveNetwork } from '@zkpay/sdk/mint';
import { AGENT_PROMPT, openNetworkNames } from '@zkpay/site';
import { compileErrors } from '@zkpay/site/samples';
import { describe, expect, it } from 'vitest';
import { CONTENT_DIR, readGuides } from './guides.ts';

describe('guides', () => {
  const guides = readGuides();

  it('puts the first guide on the front page and gives every guide its own path', () => {
    expect(guides[0]).toMatchObject({ slug: 'get-started', path: '/', title: 'Get started' });
    expect(new Set(guides.map((guide) => guide.path)).size).toBe(guides.length);
    expect(guides.map((guide) => guide.path)).toContain('/destinations');
  });

  it('gives coding agents the prompt that every zkpay site gives them', () => {
    expect(guides.find((guide) => guide.slug === 'agents')?.markdown).toContain(AGENT_PROMPT);
  });

  it('starts with the networks that are open in the registry', () => {
    const mainnets = listNetworks({ status: 'active' }).filter(({ testnet }) => !testnet);

    expect(mainnets, 'The first guide still says that only testnets are open').toEqual([]);
    expect(guides[0]?.markdown).toContain(`Only testnets are open today: ${openNetworkNames()}.`);
  });

  it('lists every network with the decimals that the registry has', () => {
    const snapshot = getSnapshot();
    const registry = createRegistryClient(snapshot);
    const amounts = guides.find((guide) => guide.slug === 'amounts')?.markdown ?? '';
    const documented = [...amounts.matchAll(/^\| [^|]+ \| `([a-z-]+)` \| ([^|]+) \|$/gm)].map(
      ([, name = '', assets = '']) => [resolveNetwork(registry, name).caip2, assets.split(', ').sort()],
    );

    const inRegistry = snapshot.networks
      .filter(({ family }) => ['eip155', 'solana', 'sui'].includes(family))
      .map(({ caip2 }) => [
        caip2,
        snapshot.assets
          .filter((asset) => asset.network === caip2)
          .map((asset) => `${asset.symbol} ${String(asset.decimals)}`)
          .sort(),
      ]);
    expect(Object.fromEntries(documented)).toEqual(Object.fromEntries(inRegistry));
  });

  it('sends whole numbers of the smallest unit or parseAssetAmount in every example', () => {
    const shAmounts = guides.flatMap(({ markdown }) =>
      [...markdown.matchAll(/```sh\n([\s\S]*?)```/g)].flatMap(([, code = '']) =>
        [...code.matchAll(/"?amount"?: (.+?),?$/gm)].map((match) => match[1] ?? ''),
      ),
    );
    const tsAmounts = guides.flatMap(({ markdown }) =>
      [...markdown.matchAll(/```ts\n([\s\S]*?)```/g)].flatMap(([, code = '']) =>
        [...code.matchAll(/"?amount"?: (.+?),?$/gm)].map((match) => match[1] ?? ''),
      ),
    );
    expect(shAmounts.length + tsAmounts.length).toBeGreaterThan(0);
    expect(shAmounts.filter((amount) => !/^(['"])[1-9]\d*\1$/.test(amount))).toEqual([]);
    expect(
      tsAmounts.filter(
        (amount) => !/^(['"])[1-9]\d*\1$/.test(amount) && !/^parseAssetAmount\(/.test(amount),
      ),
    ).toEqual([]);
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
