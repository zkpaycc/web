import path from 'node:path';
import { createRegistryClient, getSnapshot } from '@zkpay/registry';
import { resolveNetwork } from '@zkpay/sdk/mint';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { CONTENT_DIR, readGuides, renderLlmsTxt } from '../guides.ts';

const REPO_ROOT = path.resolve(import.meta.dirname, '../../..');
const COMPILER_OPTIONS: ts.CompilerOptions = {
  target: ts.ScriptTarget.ES2024,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  lib: ['lib.es2024.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'],
  types: ['node'],
  typeRoots: [path.join(REPO_ROOT, 'node_modules/@types')],
  strict: true,
  exactOptionalPropertyTypes: true,
  noPropertyAccessFromIndexSignature: true,
  skipLibCheck: true,
  noEmit: true,
};

function compileErrors(sources: ReadonlyMap<string, string>): string[] {
  const host = ts.createCompilerHost(COMPILER_OPTIONS);
  const readFromDisk = host.getSourceFile.bind(host);
  const existsOnDisk = host.fileExists.bind(host);
  host.fileExists = (file) => sources.has(file) || existsOnDisk(file);
  host.getSourceFile = (file, languageVersion) => {
    const source = sources.get(file);
    return source === undefined
      ? readFromDisk(file, languageVersion)
      : ts.createSourceFile(file, source, languageVersion);
  };
  const program = ts.createProgram([...sources.keys()], COMPILER_OPTIONS, host);
  return ts
    .getPreEmitDiagnostics(program)
    .map(
      ({ file, messageText }) =>
        `${path.basename(file?.fileName ?? '')}: ${ts.flattenDiagnosticMessageText(messageText, '\n')}`,
    );
}

describe('guides', () => {
  const guides = readGuides();

  it('puts the first guide on the front page and gives every guide its own path', () => {
    expect(guides[0]).toMatchObject({ slug: 'get-started', path: '/', title: 'Get started' });
    expect(new Set(guides.map((guide) => guide.path)).size).toBe(guides.length);
    expect(guides.map((guide) => guide.path)).toContain('/destinations');
  });

  it('gives headings ids to link to', () => {
    expect(guides[0]?.html).toContain('<h2 id="making-retries-safe">');
  });

  it('links only to pages that exist', () => {
    const paths = new Set([...guides.map((guide) => guide.path), '/api']);
    const internalLinks = guides.flatMap((guide) =>
      [...guide.html.matchAll(/href="(\/[^"#]*)/g)].map((match) => match[1] ?? ''),
    );
    expect(internalLinks.length).toBeGreaterThan(0);
    expect(internalLinks.filter((link) => !paths.has(link))).toEqual([]);
  });

  it('lists every guide in llms.txt', () => {
    const llmsTxt = renderLlmsTxt(guides);
    for (const guide of guides) {
      expect(llmsTxt).toContain(`https://docs.zkpay.cc/${guide.slug}.md`);
    }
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

  it('sends whole numbers of the smallest unit in every example', () => {
    const amounts = guides.flatMap(({ markdown }) =>
      [...markdown.matchAll(/```(?:ts|sh)\n([\s\S]*?)```/g)].flatMap(([, code = '']) =>
        [...code.matchAll(/"?amount"?: (.+?),?$/gm)].map((match) => match[1] ?? ''),
      ),
    );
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
