// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { AppFooter } from '@zkpay/ui/components/app-footer';
import { CopyButton } from '@zkpay/ui/components/copy-button';
import { DisplaySettings } from '@zkpay/ui/components/display-settings';
import { ExternalLink } from '@zkpay/ui/components/link';
import { PasteButton } from '@zkpay/ui/components/paste-button';
import { SkipLink } from '@zkpay/ui/components/skip-link';
import { UiProvider, type UiStrings } from '@zkpay/ui/components/ui-provider';
import { AddressBlock, AddressPlaceholder } from '@zkpay/ui/payment/address-block';
import { IdText } from '@zkpay/ui/payment/id-text';
import { NetworkBadge } from '@zkpay/ui/payment/network-badge';
import { PaymentQr } from '@zkpay/ui/payment/payment-qr';
import { uiEn } from '../../../i18n/src/ui.en.ts';

const ADDRESS = '0x9F3a6c1e5B7D2048aAc41b2E6f0D9b83C75e1A24';

const isFunction = (message: unknown): message is (...values: unknown[]) => string => typeof message === 'function';

/** Puts everything an app passes in between brackets, so that what a component adds stands out. */
function inBrackets(messages: unknown): unknown {
  if (typeof messages === 'string') return `[${messages}]`;
  if (isFunction(messages)) return (...values: unknown[]) => `[${messages(...values)}]`;
  return Object.fromEntries(
    Object.entries(messages as object).map(([name, message]: [string, unknown]) => [name, inBrackets(message)]),
  );
}

const BRACKETED = inBrackets(uiEn) as UiStrings;

function withoutBrackets(text: string): string {
  const shorter = text.replaceAll(/\[[^[\]]*\]/g, '');
  return shorter === text ? text : withoutBrackets(shorter);
}

function findOwnWords(): readonly string[] {
  const values = 'bdi, textarea';
  const texts = [...document.querySelectorAll('body *')]
    .filter((element) => element.closest(values) === null)
    .flatMap((element) => [
      [...element.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE).map((node) => node.textContent).join(''),
      ...['aria-label', 'title', 'placeholder', 'alt'].map((name) => element.getAttribute(name) ?? ''),
    ]);
  return texts.map(withoutBrackets).filter((text) => /\p{L}/u.test(text));
}

const SETTINGS = <DisplaySettings language={{ current: 'en', choices: [{ value: 'en', label: '[English]' }], onChange: () => undefined }} />;

interface Case {
  readonly name: string;
  readonly element: ReactElement;
  readonly press?: string;
}

const CASES: readonly Case[] = [
  { name: 'SkipLink', element: <SkipLink /> },
  { name: 'ExternalLink', element: <ExternalLink href="https://example.org">[A link]</ExternalLink> },
  { name: 'AppFooter', element: <AppFooter /> },
  { name: 'CopyButton when the browser refuses', element: <CopyButton value="25.00" label="[Copy amount]" />, press: '[Copy amount]' },
  { name: 'PasteButton when the browser refuses', element: <PasteButton onPaste={() => undefined} />, press: '[Paste]' },
  { name: 'DisplaySettings', element: SETTINGS, press: '[Display settings]' },
  { name: 'AddressBlock', element: <AddressBlock address={ADDRESS} network="Base" caseSensitive /> },
  { name: 'AddressPlaceholder', element: <AddressPlaceholder network="Base" characters={42} /> },
  { name: 'IdText', element: <IdText id={`zkpay1${'q'.repeat(60)}`} />, press: '[Show all]' },
  { name: 'NetworkBadge', element: <NetworkBadge name="[Base Sepolia]" testnet /> },
  { name: 'PaymentQr', element: <PaymentQr address={ADDRESS} requestUri={`ethereum:${ADDRESS}`} caption="[Scan]" /> },
  { name: 'PaymentQr that is too large', element: <PaymentQr address={'x'.repeat(5000)} caption="[Scan]" /> },
];

describe('the shared components', () => {
  afterEach(cleanup);

  it.each(CASES)('$name says only what the app passes in', async ({ element, press }) => {
    render(<UiProvider strings={BRACKETED}>{element}</UiProvider>);
    if (press !== undefined) {
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: press }));
        await Promise.resolve();
      });
    }

    expect(document.body.textContent).toContain('[');
    expect(findOwnWords()).toEqual([]);
  });
});
