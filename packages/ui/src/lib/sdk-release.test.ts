import { describe, expect, it } from 'vitest';
import {
  CHECKOUT_BROWSER_SCRIPT,
  CHECKOUT_BROWSER_URL,
  CHECKOUT_VERSION,
  RECOVER_CLI,
  RECOVER_CLI_VERSION,
} from './sdk-release.ts';

const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

describe('sdk-release', () => {
  it('defines valid semver versions for checkout and recover CLI', () => {
    expect(CHECKOUT_VERSION).toMatch(SEMVER);
    expect(RECOVER_CLI_VERSION).toMatch(SEMVER);
  });

  it('derives the checkout browser URL and script tag from CHECKOUT_VERSION', () => {
    expect(CHECKOUT_BROWSER_URL).toBe(
      `https://unpkg.com/@zkpay/checkout@${CHECKOUT_VERSION}/dist/browser.js`,
    );
    expect(CHECKOUT_BROWSER_SCRIPT).toBe(
      `<script type="module" src="${CHECKOUT_BROWSER_URL}"></script>`,
    );
  });

  it('derives the recover CLI command from RECOVER_CLI_VERSION', () => {
    expect(RECOVER_CLI).toBe(`npx zkpay-recover@${RECOVER_CLI_VERSION}`);
  });
});
