import { describe, expect, it } from 'vitest';
import { findWeakWorkflows } from './check-workflows.ts';
import { THIS_REPO, repoWith } from './test-repo.ts';

const AUDIT = '      - run: pnpm audit --prod --audit-level=high\n';

describe('the check of the GitHub workflows', () => {
  it('passes on this repo', () => {
    expect(findWeakWorkflows(THIS_REPO)).toEqual([]);
  });

  it.each([
    'actions/checkout@v7',
    'actions/checkout@main',
    'actions/checkout@0ad4b8fadaa221de15dcec353f45205ec38ea70b',
    'docker://alpine:latest',
  ])('refuses the action %s, which can change or says nothing', (action) => {
    const root = repoWith({ '.github/workflows/ci.yml': `${AUDIT}      - uses: ${action} # a note\n` });

    expect(findWeakWorkflows(root)).toEqual([
      {
        file: '.github/workflows/ci.yml',
        line: 2,
        message: `"${action}" needs an exact version such as @v1.2.3`,
      },
    ]);
  });

  it.each(['actions/checkout@v7.0.1', './.github/actions/setup'])('accepts the action %s', (action) => {
    const root = repoWith({ '.github/workflows/ci.yml': `${AUDIT}      - uses: ${action}\n` });

    expect(findWeakWorkflows(root)).toEqual([]);
  });

  it.each(['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID', 'cloudflare/wrangler-action'])(
    'refuses a workflow with %s, because deploys start on our own computer',
    (word) => {
      const root = repoWith({ '.github/workflows/ci.yml': `${AUDIT}      # ${word}\n` });

      expect(findWeakWorkflows(root)).toEqual([
        {
          file: '.github/workflows/ci.yml',
          line: 2,
          message: `"${word}": GitHub holds no Cloudflare login, so deploy with pnpm deploy:*`,
        },
      ]);
    },
  );

  it.each([
    ['is commented out', 'ci.yml', `# ${AUDIT.trim()}\n`],
    ['is in another workflow', 'build.yml', AUDIT],
  ])('refuses a repo whose dependency audit %s', (_case, workflow, content) => {
    const root = repoWith({ [`.github/workflows/${workflow}`]: content });

    expect(findWeakWorkflows(root)).toEqual([
      { file: '.github/workflows/ci.yml', message: 'has to run "pnpm audit --prod --audit-level=high"' },
    ]);
  });
});
