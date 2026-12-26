import { describe, expect, it } from 'vitest';
import { findAnalytics } from './check-no-analytics.ts';
import { THIS_REPO, repoWith } from './test-repo.ts';

describe('the check for analytics', () => {
  it('passes on this repo', () => {
    expect(findAnalytics(THIS_REPO)).toEqual([]);
  });

  it.each([
    'api2.amplitude.com',
    'api.segment.io',
    'www.google-analytics.com',
    'www.googletagmanager.com',
    'o1.ingest.sentry.io',
    'api.mixpanel.com',
    'plausible.io',
    'eu.posthog.com',
    'static.hotjar.com',
    'widget.intercom.io',
  ])('refuses %s', (host) => {
    const root = repoWith({ 'apps/shop/src/main.tsx': `\nload('https://${host}/a.js');\n` });

    expect(findAnalytics(root)).toEqual([
      expect.objectContaining({ file: 'apps/shop/src/main.tsx', line: 2 }),
    ]);
  });

  it.each([
    'apps/shop/index.html',
    'apps/shop/public/config.json',
    'apps/shop/public/load.js',
    'packages/kit/build.mjs',
    'packages/kit/src/kit.css',
    'packages/kit/src/track.ts',
  ])('looks at %s', (file) => {
    expect(findAnalytics(repoWith({ [file]: 'https://plausible.io' }))).toHaveLength(1);
  });
});
