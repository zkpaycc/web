import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const VERSION = 'v2.0.20261225-0123456789ab';

/** Stand-ins for every command that reaches git, GitHub, Cloudflare, Google or a live site. */
const COMMANDS = {
  date: `[ "$2" = +%Y%m%d ] && echo 20261225 || echo 2026-12-25T00:00:00Z`,
  sleep: ``,
  gcloud: `echo zkpay-worker@acme-pay.iam.gserviceaccount.com`,
  git: `
case "$*" in
  "rev-parse --abbrev-ref HEAD") echo "$BRANCH" ;;
  "status --porcelain") printf '%s' "$UNCOMMITTED" ;;
  "rev-parse HEAD") echo 0123456789abcdef0123456789abcdef01234567 ;;
  "rev-parse origin/main") echo "$ORIGIN_MAIN" ;;
  "rev-parse -q --verify "*) grep -qxF "$4" <<<"$EXISTING_TAG" ;;
  "push origin refs/tags/"*) echo "tag $3" >>"$CHANGES" ;;
esac`,
  gh: `
case "$*" in
  *"/actions/workflows/"*) echo "$PASSING_RUNS" ;;
  *"/statuses "*) cat >/dev/null ;;
  *"/deployments "*) sed -E 's/.*"description":"([^"]*)".*/github \\1/' <<<"$(cat)" >>"$CHANGES"; echo 7 ;;
esac`,
  pnpm: `
app="$(basename "$PWD")"
case "$*" in
  "exec wrangler deploy "* | "exec wrangler pages deploy "*)
    [ "$app" != "$FAILING_APP" ] || exit 1
    echo "live $app" >>"$CHANGES"
    if [ "$app" = realtime ]; then
      sed -E 's/.*REALTIME_VERSION:([^ ]+).*/{"version":"\\1"}/' <<<"$*" >"$LIVE/realtime"
    else
      cp dist/version.json "$LIVE/$app"
    fi ;;
esac`,
  curl: `
for url; do :; done
case "$url" in
  https://pay.*) app=pay ;; https://app.*) app=dashboard ;; https://docs.*) app=docs ;; https://zkpay.cc/*) app=homepage ;; https://rt.*) app=realtime ;;
esac
case "$*" in
  *" -I "*) printf 'HTTP/2 200\\nstrict-transport-security: max-age=1\\ncontent-security-policy: none\\n' | grep -v "^$MISSING_HEADER:" ;;
  *) [ -n "$OLD_VERSION" ] && echo "$OLD_VERSION" || cat "$LIVE/$app" ;;
esac`,
};

const EVERYTHING_FINE = {
  BRANCH: 'main',
  UNCOMMITTED: '',
  ORIGIN_MAIN: '0123456789abcdef0123456789abcdef01234567',
  EXISTING_TAG: '',
  PASSING_RUNS: '1',
  FAILING_APP: '',
  MISSING_HEADER: 'none',
  OLD_VERSION: '',
};

const liveAndRecorded = (app: string, version = VERSION): readonly string[] => [
  `live ${app}`,
  `tag refs/tags/deploy/${app}/${version}`,
  `github Deploy web (${app}) ${version}`,
];

describe('scripts/deploy-live.sh', { timeout: 30_000 }, () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'zkpay-deploy-'));
    const sites = ['pay', 'dashboard', 'docs', 'homepage'].map((app) => `apps/${app}/dist`);
    for (const folder of ['bin', 'live', 'scripts', 'apps/realtime', ...sites]) {
      mkdirSync(path.join(root, folder), { recursive: true });
    }
    copyFileSync(path.join(import.meta.dirname, 'deploy-live.sh'), path.join(root, 'scripts/deploy-live.sh'));
    symlinkSync(process.execPath, path.join(root, 'bin/node'));
    for (const [name, body] of Object.entries(COMMANDS)) {
      writeFileSync(path.join(root, 'bin', name), `#!/usr/bin/env bash\n${body}\n`, { mode: 0o755 });
    }
  });

  afterEach(() => {
    rmSync(root, { recursive: true });
  });

  function deploy(
    target: string,
    situation: Partial<typeof EVERYTHING_FINE> = {},
  ): { readonly status: number | null; readonly stderr: string; readonly changes: readonly string[] } {
    const changes = path.join(root, 'changes.log');
    const { status, stderr } = spawnSync('bash', [path.join(root, 'scripts/deploy-live.sh'), target], {
      encoding: 'utf8',
      env: {
        PATH: `${root}/bin:/usr/bin:/bin`,
        HOME: root,
        CHANGES: changes,
        LIVE: path.join(root, 'live'),
        ...EVERYTHING_FINE,
        ...situation,
      },
    });
    return { status, stderr, changes: existsSync(changes) ? readFileSync(changes, 'utf8').trim().split('\n') : [] };
  }

  it.each(['pay', 'dashboard', 'docs', 'homepage', 'realtime'])('puts %s live, then records it', (app) => {
    expect(deploy(app)).toMatchObject({ status: 0, changes: liveAndRecorded(app) });
  });

  it('records each app of "all" before it starts with the next one', () => {
    expect(deploy('all')).toMatchObject({
      status: 0,
      changes: ['realtime', 'pay', 'dashboard', 'docs', 'homepage'].flatMap((app) => liveAndRecorded(app)),
    });
  });

  it('stops at the app that fails, and keeps the records of the ones before it', () => {
    expect(deploy('all', { FAILING_APP: 'dashboard' })).toMatchObject({
      status: 1,
      changes: ['realtime', 'pay'].flatMap((app) => liveAndRecorded(app)),
    });
  });

  it.each(['strict-transport-security', 'content-security-policy'])(
    'fails when the live page has no %s header, and still records what is live',
    (header) => {
      const { status, stderr, changes } = deploy('pay', { MISSING_HEADER: header });

      expect(status).toBe(1);
      expect(stderr).toContain(`https://pay.zkpay.cc is live, but answers without a ${header} header`);
      expect(changes).toEqual(liveAndRecorded('pay'));
    },
  );

  it('records nothing when the site still answers with an older version', () => {
    const { status, stderr, changes } = deploy('pay', { OLD_VERSION: '{"version":"v2.0.older"}' });

    expect(status).toBe(1);
    expect(stderr).toContain(`expected '${VERSION}', got 'v2.0.older'`);
    expect(changes).toEqual(['live pay']);
  });

  it('gives a second deploy of the same commit a version of its own', () => {
    expect(deploy('pay', { EXISTING_TAG: `refs/tags/deploy/pay/${VERSION}` })).toMatchObject({
      status: 0,
      changes: liveAndRecorded('pay', `${VERSION}-2`),
    });
  });

  it.each([
    ['another branch is checked out', { BRANCH: 'feat/x' }],
    ['something is not committed', { UNCOMMITTED: ' M package.json' }],
    ['main has moved on', { ORIGIN_MAIN: 'fedcba9876543210fedcba9876543210fedcba98' }],
    ['CI has not passed', { PASSING_RUNS: '0' }],
  ])('changes nothing when %s', (_case, situation) => {
    expect(deploy('all', situation)).toMatchObject({ status: 1, changes: [] });
  });
});
