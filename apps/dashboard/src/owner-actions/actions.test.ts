import { describe, expect, it } from 'vitest';
import { API_TEXTS, MERCHANT } from '../../test/api-texts.ts';
import {
  addWebhookEndpoint,
  createApiKey,
  inviteWallet,
  removeWallet,
  retireDestination,
  setDestinations,
  setUpAccount,
  type OwnerAction,
} from './actions.ts';
import { issuedAtIn, signingText } from './signing-text.ts';

const EVM_ADDRESS = '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC';
const NEXT_EVM_ADDRESS = '0x90F79bf6EB2c4f870365E785982E1f101E93b906';
const SOLANA_ADDRESS = '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM';
const SUI_ADDRESS = `0x${'ab'.repeat(32)}`;
const STAFF_ID = '04e31b56-1669-4394-9e9e-afe056d8be50';
const STAFF_ADDRESS = '0x6c889013fb165a3a991a62d706af2435d3145a2655347074db6fc94b0eb97ad3';

const WALLETS = [
  {
    family: 'eip155',
    network: 'eip155:84532',
    networkName: 'Base Sepolia',
    address: EVM_ADDRESS.toLowerCase(),
  },
  {
    family: 'solana',
    network: 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1',
    networkName: 'Solana Devnet',
    address: ` ${SOLANA_ADDRESS} `,
  },
  {
    family: 'sui',
    network: 'sui:testnet',
    networkName: 'Sui Testnet',
    address: `0x${'AB'.repeat(32)}`,
  },
] as const;

const CASES: readonly (readonly [keyof typeof API_TEXTS, OwnerAction, object])[] = [
  [
    'setup',
    setUpAccount(WALLETS, true),
    {
      destinations: [
        { network: 'eip155:84532', destination: EVM_ADDRESS },
        { network: 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1', destination: SOLANA_ADDRESS },
        { network: 'sui:testnet', destination: SUI_ADDRESS },
      ],
      create_starter_keys: true,
    },
  ],
  [
    'change',
    setDestinations({
      family: 'eip155',
      livemode: true,
      address: NEXT_EVM_ADDRESS.toLowerCase(),
      targets: [{ network: 'eip155:8453', networkName: 'Base', replacedAddress: EVM_ADDRESS }],
    }),
    { networks: ['eip155:8453'], destination: NEXT_EVM_ADDRESS },
  ],
  [
    'add',
    setDestinations({
      family: 'eip155',
      livemode: false,
      address: '0x15d34aaf54267db7d7c367839aaf71a00a2c6a65',
      targets: [{ network: 'eip155:84532', networkName: 'Base Sepolia', replacedAddress: null }],
    }),
    {
      networks: ['eip155:84532'],
      destination: '0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65',
    },
  ],
  [
    'batch',
    setDestinations({
      family: 'eip155',
      livemode: true,
      address: NEXT_EVM_ADDRESS.toLowerCase(),
      targets: [
        { network: 'eip155:8453', networkName: 'Base', replacedAddress: EVM_ADDRESS },
        { network: 'eip155:1', networkName: 'Ethereum', replacedAddress: null },
      ],
    }),
    {
      networks: ['eip155:1', 'eip155:8453'],
      destination: NEXT_EVM_ADDRESS,
    },
  ],
  [
    'retire',
    retireDestination({
      id: 'an-id',
      family: 'eip155',
      network: 'eip155:8453',
      networkName: 'Base',
      livemode: true,
      address: NEXT_EVM_ADDRESS,
    }),
    { destination_id: 'an-id' },
  ],
  [
    'testKey',
    createApiKey({
      name: ' Shop server ',
      scopes: ['payments:write', 'payments:read'],
      testMode: true,
    }),
    { name: 'Shop server', scopes: ['payments:read', 'payments:write'], test_mode: true },
  ],
  [
    'liveKey',
    createApiKey({ name: 'Till', scopes: ['payments:read'], testMode: false }),
    { name: 'Till', scopes: ['payments:read'], test_mode: false },
  ],
  [
    'invite',
    inviteWallet({ family: 'sui', address: `0x${'CD'.repeat(32)}` }),
    { family: 'sui', address: `0x${'cd'.repeat(32)}`, role: 'staff' },
  ],
  [
    'removal',
    removeWallet({ id: STAFF_ID, family: 'sui', address: STAFF_ADDRESS, role: 'staff' }),
    { wallet_id: STAFF_ID },
  ],
  [
    'webhook',
    addWebhookEndpoint(' https://shop.example/hook '),
    { url: 'https://shop.example/hook', types: null },
  ],
];

describe('the text of an owner action', () => {
  it.each(CASES)('is the one the API writes: %s', (name, action, params) => {
    const text = API_TEXTS[name];
    const nonce = /^Nonce: (.*)$/m.exec(text)?.[1] ?? '';

    expect(
      signingText(
        action,
        { merchant: MERCHANT, origin: 'https://app.zkpay.cc' },
        { nonce, issuedAt: issuedAtIn(text) },
      ),
    ).toBe(text);
    expect(action.params).toEqual(params);
  });

  it.each([
    ['a second line in the merchant name', { display_name: 'Acme\nOrigin: https://other.example' }],
    ['text that runs backwards', { display_name: 'Acme \u202e' }],
  ])('is not made with %s', (_, merchant) => {
    expect(() =>
      signingText(
        createApiKey({ name: 'Till', scopes: ['payments:read'], testMode: true }),
        { merchant: { ...MERCHANT, ...merchant }, origin: 'https://app.zkpay.cc' },
        { nonce: 'ab'.repeat(48), issuedAt: '2026-12-18T14:00:00Z' },
      ),
    ).toThrow('Nothing was signed');
  });

  it.each(['', 'shop.example/hook', 'http://shop.example/hook', 'ftp://shop.example/hook'])(
    'is not made for the webhook address "%s"',
    (url) => {
      expect(() => addWebhookEndpoint(url)).toThrow('It has to start with https://.');
    },
  );

  it('names an address that is mistyped before anything is asked', () => {
    expect(() =>
      setDestinations({
        family: 'eip155',
        livemode: false,
        address: SOLANA_ADDRESS,
        targets: [{ network: 'eip155:84532', networkName: 'Base Sepolia', replacedAddress: null }],
      }),
    ).toThrow("This isn't a valid EVM address");
  });
});
