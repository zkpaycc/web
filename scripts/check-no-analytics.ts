import { findInLines, listSources, report, type TextRule, type Violation } from './repo.ts';

const HOSTS: TextRule = {
  pattern:
    /\b(?:amplitude\.com|api\.segment\.io|google-analytics\.com|googletagmanager\.com|ingest\.sentry\.io|mixpanel\.com|plausible\.io|posthog\.com|static\.hotjar\.com|widget\.intercom\.io)\b/gi,
  message: 'our pages tell nobody what a visitor does',
};

export function findAnalytics(rootDir: string): Violation[] {
  return findInLines(rootDir, listSources(rootDir, 'css', 'html', 'js', 'json', 'mjs', 'ts', 'tsx'), [HOSTS]);
}

if (import.meta.main) report(findAnalytics(process.cwd()), 'no app or package names a host for analytics');
