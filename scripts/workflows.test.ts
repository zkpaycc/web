import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { findWeakWorkflows } from './check-workflows.ts';
import { THIS_REPO, repoWith } from './test-repo.ts';

const CI = '.github/workflows/ci.yml';
const AUDIT = 'pnpm audit --prod --audit-level=high';

function workflow(extraSteps = '', topLevel = '', extraJobs = ''): string {
  return [
    'name: ci',
    'on: push',
    topLevel,
    'jobs:',
    '  verify:',
    '    runs-on: ubuntu-latest',
    '    steps:',
    `      - run: ${AUDIT}`,
    extraSteps,
    extraJobs,
  ]
    .filter((part) => part !== '')
    .join('\n')
    .concat('\n');
}

describe('the check of the GitHub workflows', () => {
  it('passes on this repo', () => {
    expect(findWeakWorkflows(THIS_REPO)).toEqual([]);
  });

  it.each([
    'actions/checkout@v7',
    'actions/checkout@main',
    'actions/checkout@0ad4b8fadaa221de15dcec353f45205ec38ea70b',
    'actions/checkout@v7.0.1@sha256:abc',
    'docker://alpine:latest',
  ])('refuses the action %s, which can change or says nothing', (action) => {
    const root = repoWith({ [CI]: workflow(`      - uses: ${action} # a note`) });

    expect(findWeakWorkflows(root)).toEqual([
      {
        file: CI,
        line: 8,
        message: `"${action}" needs an exact version such as @v1.2.3`,
      },
    ]);
  });

  it.each(['actions/checkout@v7.0.1', './.github/actions/setup'])('accepts the action %s', (action) => {
    const root = repoWith({ [CI]: workflow(`      - uses: ${action}`) });

    expect(findWeakWorkflows(root)).toEqual([]);
  });

  it.each(['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID', 'cloudflare/wrangler-action'])(
    'refuses a workflow with %s, because deploys start on our own computer',
    (word) => {
      const root = repoWith({ [CI]: workflow(`      # ${word}`) });

      expect(findWeakWorkflows(root)).toEqual([
        {
          file: CI,
          line: 8,
          message: `"${word}": GitHub holds no Cloudflare login, so deploy with pnpm deploy:*`,
        },
      ]);
    },
  );

  it.each([
    ['secrets.CLOUD_TOKEN', workflow('      - run: echo ok\n        env:\n          A: ${{ secrets.CLOUD_TOKEN }}')],
    ["secrets['X']", workflow("      - run: echo ok\n        env:\n          A: ${{ secrets['X'] }}")],
    ['toJSON(secrets)', workflow('      - run: echo ok\n        env:\n          A: ${{ toJSON(secrets) }}')],
    ['bare secrets in if:', workflow("      - if: secrets.CLOUD_TOKEN != ''\n        run: echo ok")],
    ['secrets: inherit', workflow('', '', '  deploy:\n    uses: org/repo/.github/workflows/deploy.yml@v1.0.0\n    secrets: inherit')],
    ['permissions: write-all', workflow('', 'permissions: write-all')],
    ['id-token: write', workflow('', 'permissions:\n  id-token: write')],
    ["quoted 'id-token'", workflow('', "permissions:\n  'id-token': write")],
    ["quoted 'write'", workflow('', "permissions:\n  id-token: 'write'")],
    ['id-token: read', workflow('', 'permissions:\n  id-token: read')],
  ])('refuses %s, because whoever takes over GitHub could deploy with it', (_case, content) => {
    const violations = findWeakWorkflows(repoWith({ [CI]: content }));

    expect(violations).toHaveLength(1);
    expect(violations[0]).toMatchObject({
      file: CI,
      message: expect.stringContaining('lets GitHub log in somewhere. A person deploys, not a workflow') as string,
    });
  });

  it('looks at files that end in .yaml too', () => {
    const root = repoWith({
      [CI]: workflow(),
      '.github/workflows/deploy.yaml': 'name: deploy\non: push\npermissions:\n  id-token: write\njobs:\n  a:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo hi\n',
    });

    expect(findWeakWorkflows(root)).toEqual([
      {
        file: '.github/workflows/deploy.yaml',
        line: 4,
        message: '"id-token: write" lets GitHub log in somewhere. A person deploys, not a workflow',
      },
    ]);
  });

  it('accepts a workflow that asks for no token and only mentions secrets', () => {
    const content = workflow(
      [
        "      - if: contains(github.event.pull_request.title, 'secrets') && needs.check-secrets.result == 'success'",
        '        run: echo "no secrets here"',
        '        env:',
        '          A: ${{ vars.my_secrets }}',
      ].join('\n'),
      "permissions:\n  contents: read\n  'id-token': 'none'",
    );

    expect(findWeakWorkflows(repoWith({ [CI]: content }))).toEqual([]);
  });

  it.each([
    ['is commented out', CI, `name: ci\non: push\njobs:\n  verify:\n    runs-on: ubuntu-latest\n    steps:\n      # - run: ${AUDIT}\n      - run: echo ok\n`],
    ['lets everything pass', CI, `name: ci\non: push\njobs:\n  verify:\n    runs-on: ubuntu-latest\n    steps:\n      - run: ${AUDIT} || true\n`],
    ['is in another workflow', '.github/workflows/build.yml', workflow()],
  ])('refuses a repo whose dependency audit %s', (_case, file, content) => {
    const root = repoWith({ [file]: content });

    expect(findWeakWorkflows(root)).toEqual([
      { file: CI, message: `has to run "${AUDIT}"` },
    ]);
  });

  it('leaves out no package, browser or shard, and waits for every job', async () => {
    interface MatrixEntry {
      readonly label: string;
      readonly artifact: string;
      readonly trace_paths: string;
      readonly command: string;
    }
    const doc = parse(fs.readFileSync(path.join(THIS_REPO, CI), 'utf8')) as {
      readonly jobs: {
        readonly unit: {
          readonly strategy: { readonly matrix: { readonly shard: readonly number[] } };
          readonly steps: readonly { readonly run?: string }[];
        };
        readonly e2e: {
          readonly container: { readonly image: string };
          readonly strategy: { readonly matrix: { readonly include: readonly MatrixEntry[] } };
        };
        readonly verify: { readonly needs: readonly string[] };
      };
    };

    const rootPkg = JSON.parse(fs.readFileSync(path.join(THIS_REPO, 'package.json'), 'utf8')) as {
      readonly devDependencies: Readonly<Record<string, string>>;
    };
    const playwrightVersion = rootPkg.devDependencies['@playwright/test'];
    expect(doc.jobs.e2e.container.image).toBe(
      `mcr.microsoft.com/playwright:v${String(playwrightVersion)}-resolute`,
    );

    const e2ePackages = fs
      .globSync('{apps,packages}/*/package.json', { cwd: THIS_REPO })
      .filter((pkgFile) => {
        const pkg = JSON.parse(fs.readFileSync(path.join(THIS_REPO, pkgFile), 'utf8')) as {
          readonly scripts?: Readonly<Record<string, string>>;
        };
        return pkg.scripts?.['test:e2e'] !== undefined;
      })
      .map((pkgFile) => path.dirname(pkgFile))
      .sort();

    const entries = doc.jobs.e2e.strategy.matrix.include;
    const artifacts = entries.map((entry) => entry.artifact);
    expect(new Set(artifacts).size).toBe(artifacts.length);
    for (const artifact of artifacts) {
      expect(artifact).toMatch(/^[a-z0-9-]+$/);
    }

    const e2eProjectsByDir = new Map<string, readonly string[]>();
    const expectedProjects = new Set<string>();
    for (const dir of e2ePackages) {
      const configUrl = pathToFileURL(path.join(THIS_REPO, dir, 'playwright.config.ts')).href;
      const mod = (await import(configUrl)) as {
        readonly default?: { readonly projects?: readonly { readonly name: string }[] };
      };
      const projects = mod.default?.projects ?? [];
      expect(projects.length, dir).toBeGreaterThan(0);
      const names = projects.map((project) => project.name);
      e2eProjectsByDir.set(dir, names);
      for (const name of names) {
        expectedProjects.add(`${dir}:${name}`);
      }
    }

    const coveredDirs = new Set<string>();
    const coveredProjects = new Set<string>();
    const grepPairs = new Map<string, Set<string>>();
    const shardsByGroup = new Map<string, { total: number; indices: number[] }>();
    const invocationRe = /\(cd (\S+) && pnpm exec playwright test([^)]*)\)/g;

    for (const entry of entries) {
      const matches = [...entry.command.matchAll(invocationRe)];
      expect(matches.length, entry.label).toBeGreaterThan(0);
      for (const match of matches) {
        const dir = match[1] ?? '';
        const args = (match[2] ?? '').trim();
        coveredDirs.add(dir);

        const explicitProjects = [...args.matchAll(/--project=(\S+)/g)].map((m) => m[1] ?? '');
        const projectsForRun = explicitProjects.length > 0 ? explicitProjects : (e2eProjectsByDir.get(dir) ?? []);
        for (const project of projectsForRun) {
          coveredProjects.add(`${dir}:${project}`);
        }
        const grepMatch = /--(grep-invert|grep) "([^"]+)"/.exec(args);
        const mode = grepMatch ? `${grepMatch[1] ?? ''}:${grepMatch[2] ?? ''}` : 'all';

        if (grepMatch) {
          for (const project of projectsForRun) {
            const pairKey = `${dir}:${project}:${grepMatch[2] ?? ''}`;
            const seenModes = grepPairs.get(pairKey) ?? new Set<string>();
            seenModes.add(grepMatch[1] ?? '');
            grepPairs.set(pairKey, seenModes);
          }
        }

        const shardMatch = /--shard=(\d+)\/(\d+)/.exec(args);
        if (shardMatch !== null) {
          const index = Number(shardMatch[1]);
          const total = Number(shardMatch[2]);
          for (const project of projectsForRun) {
            const groupKey = `${dir}:${project}:${mode}`;
            const existing = shardsByGroup.get(groupKey);
            if (existing === undefined) {
              shardsByGroup.set(groupKey, { total, indices: [index] });
            } else {
              expect(existing.total).toBe(total);
              existing.indices.push(index);
            }
          }
        }
      }
    }

    expect([...coveredDirs].sort()).toEqual(e2ePackages);
    expect([...coveredProjects].sort()).toEqual([...expectedProjects].sort());

    for (const [pairKey, modes] of grepPairs) {
      expect([...modes].sort(), pairKey).toEqual(['grep', 'grep-invert']);
    }
    for (const [groupKey, group] of shardsByGroup) {
      const expected = Array.from({ length: group.total }, (_, i) => i + 1);
      expect(group.indices.toSorted((a, b) => a - b), groupKey).toEqual(expected);
    }

    const unitShards = doc.jobs.unit.strategy.matrix.shard;
    expect(unitShards).toEqual(Array.from({ length: unitShards.length }, (_, i) => i + 1));
    const unitStep = doc.jobs.unit.steps.find((step) => step.run?.includes('--shard='));
    expect(unitStep?.run).toContain(`--shard=\${{ matrix.shard }}/${String(unitShards.length)}`);

    expect(doc.jobs.verify.needs).toEqual(['checks-and-build', 'lint', 'unit', 'e2e']);
  });
});
