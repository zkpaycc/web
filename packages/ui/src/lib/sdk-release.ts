export const CHECKOUT_VERSION = '2.14.0';
export const RECOVER_CLI_VERSION = '2.14.0';

export const CHECKOUT_BROWSER_URL = `https://unpkg.com/@zkpay/checkout@${CHECKOUT_VERSION}/dist/browser.js`;
export const CHECKOUT_BROWSER_SCRIPT = `<script type="module" src="${CHECKOUT_BROWSER_URL}"></script>`;
export const RECOVER_CLI = `npx zkpay-recover@${RECOVER_CLI_VERSION}`;
