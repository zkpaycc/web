import { findInLines, listFiles, readFile, report, type Violation } from './repo.ts';

const CI = '.github/workflows/ci.yml';
const AUDIT = 'pnpm audit --prod --audit-level=high';

function findLooseActions(rootDir: string, workflows: readonly string[]): Violation[] {
  return workflows.flatMap((file) =>
    readFile(rootDir, file)
      .split('\n')
      .flatMap((text, index) => {
        const [, action] = /^\s*(?:- )?uses:\s*([^\s#]+)/.exec(text) ?? [];
        if (action === undefined || action.startsWith('./') || /@v\d+\.\d+\.\d+$/.test(action)) return [];
        return [{ file, line: index + 1, message: `"${action}" needs an exact version such as @v1.2.3` }];
      }),
  );
}

function runsAudit(rootDir: string, workflows: readonly string[]): boolean {
  const steps = workflows.includes(CI) ? readFile(rootDir, CI).split('\n') : [];
  return steps.some((step) => step.trim().replace(/^(?:- )?run: /, '') === AUDIT);
}

export function findWeakWorkflows(rootDir: string): Violation[] {
  const workflows = listFiles(rootDir, '.github/workflows');
  return [
    ...findLooseActions(rootDir, workflows),
    ...findInLines(rootDir, workflows, [
      {
        pattern: /CLOUDFLARE_(?:API_TOKEN|ACCOUNT_ID)|cloudflare\/wrangler-action/g,
        message: 'GitHub holds no Cloudflare login, so deploy with pnpm deploy:*',
      },
    ]),
    ...(runsAudit(rootDir, workflows) ? [] : [{ file: CI, message: `has to run "${AUDIT}"` }]),
  ];
}

if (import.meta.main) {
  report(findWeakWorkflows(process.cwd()), 'the workflows pin their actions, hold no Cloudflare login and run the audit');
}
