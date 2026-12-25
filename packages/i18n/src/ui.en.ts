import { spellAddress } from './locales.ts';

/** What the components in `@zkpay/ui` say. */
export const uiEn = {
  close: 'Close',
  skipToContent: 'Skip to main content',
  opensInNewTab: 'opens in a new tab',

  copy: 'Copy',
  copied: 'Copied',
  copiedValue: (label: string) => `Copied: ${label}`,
  copyByHand: 'Press Ctrl+C (Cmd+C on a Mac) or long-press to copy',
  paste: 'Paste',
  pasteByHand: 'Press Ctrl+V (Cmd+V on a Mac) or long-press in the field to paste',
  showAll: 'Show all',
  showLess: 'Show less',

  displaySettings: {
    title: 'Display settings',
    language: 'Language',
    theme: 'Theme',
    themes: { system: 'System', light: 'Light', dark: 'Dark' },
    textSize: 'Text size',
    moreContrast: 'High contrast',
    moreContrastHint: 'Stronger colours and lines.',
  },

  footer: {
    seedPhrase: 'zkpay never asks for your seed phrase.',
    terms: 'Terms',
    privacy: 'Privacy',
    support: 'Support',
  },

  testnet: 'TEST',
  addressLabel: (network: string) => `${network} payment address`,
  copyAddress: (network: string) => `Copy ${network} address`,
  checkMarkedGroup: (group: string) =>
    `When your wallet shows the confirm screen, check that ${group} appears in the middle of the address.`,
  checkingAddress: 'Checking the payment address',
  spellAddress: (groups: readonly string[], markedIndex: number, caseSensitive: boolean) =>
    spellAddress(groups, markedIndex, caseSensitive),
  idLength: (characters: number) => `${String(characters)} characters`,
  qrContents: 'What this QR code contains',
  qrAddressOnly: "Wallet won't scan this? Show address-only QR",
  qrFullRequest: 'Show the full payment request',
  qrTooLarge: 'This payment is too long for a QR code. Copy the address instead.',
};

export type UiMessages = typeof uiEn;
