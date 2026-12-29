import { parseExactDecimal } from '@zkpay/i18n';
import { NETWORKS, getSnapshot } from '@zkpay/registry';
import { suggestedAmount } from '@zkpay/ui/lib/suggested-amount';
import { bytesToHex } from 'viem';
import { describe, expect, it } from 'vitest';
import { SOL_DEST, SUI_DEST } from '../../test/chain-fixtures.ts';
import { IN_ENGLISH } from '../../test/english.ts';
import { BASE, MERCHANT, SOLANA, SUI } from '../../test/payments.ts';
import { everythingOpen, testnetsOnly, withStatus } from '../../test/registries.ts';
import { OTHER_TOKEN, networkChoices, newDraft, onNetwork, readDraft, type LinkDraft } from './draft.ts';

const UNLISTED = '0x9999999999999999999999999999999999999999';
const BNB_CHAIN_USDC = '0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d';

const registry = everythingOpen();
const draftWith = (changes: Partial<LinkDraft>): LinkDraft => ({ ...newDraft(registry), address: MERCHANT, ...changes });
const read = (changes: Partial<LinkDraft>) => readDraft(draftWith(changes), registry, IN_ENGLISH);
const readOn = (network: string, address: string) =>
  readDraft({ ...onNetwork(registry, newDraft(registry), network), address }, registry, IN_ENGLISH);

describe('a new draft', () => {
  it.each([
    ['Base Sepolia', testnetsOnly()],
    ['Base', everythingOpen()],
  ])('starts with USDC on %s, the first Base network that is open', (name, open) => {
    const { network, asset } = newDraft(open);

    expect(open.getNetwork(network)?.name).toBe(name);
    expect(open.getAsset(asset)?.symbol).toBe('USDC');
  });

  it('takes USDC again on another network and keeps what the merchant typed', () => {
    const moved = onNetwork(registry, draftWith({ asset: OTHER_TOKEN, amount: '0.5' }), SOLANA);

    expect(registry.getAsset(moved.asset)?.symbol).toBe('USDC');
    expect(moved).toMatchObject({ network: SOLANA, address: MERCHANT, amount: '0.5' });
  });

  it('knows which networks are open', () => {
    const { open, closed } = networkChoices(testnetsOnly());

    expect(open.every(({ testnet }) => testnet)).toBe(true);
    expect(closed.map(({ name }) => name)).toEqual(['Ethereum', 'BNB Smart Chain', 'Base', 'Solana', 'Sui']);
  });

  it('counts a network as closed when its contract takes no new payments any more', () => {
    const { open, closed } = networkChoices(withStatus(NETWORKS.BASE_SEPOLIA, 'issuance-closed'));

    expect(open.map(({ name }) => name)).not.toContain('Base Sepolia');
    expect(closed.map(({ name }) => name)).toContain('Base Sepolia');
  });
});

describe('the amount of a draft', () => {
  it('is a suggestion for a dollar coin until the merchant types one', () => {
    expect(read({}).amountText).toBe('10.00');
    expect(readOn(NETWORKS.BSC_TESTNET, MERCHANT).amountText).toBe('');
    expect(read({ amount: '0.5' }).amountText).toBe('0.5');
    expect(read({ amount: '' }).amountText).toBe('');
  });

  it('is never suggested too small for our bot', () => {
    const suggested = getSnapshot().assets.filter(({ symbol }) => suggestedAmount(symbol) !== '');

    expect(new Set(suggested.map(({ symbol }) => symbol))).toEqual(new Set(['USDC', 'USDT']));
    for (const { id, symbol, decimals, sweepThreshold } of suggested) {
      expect(parseExactDecimal(suggestedAmount(symbol), decimals), id).toBeGreaterThanOrEqual(BigInt(sweepThreshold));
    }
  });

  it.each([
    ['25.5', 25_500_000n],
    ['', undefined],
  ])('reads "%s" in the smallest units of the coin', (amount, units) => {
    const reading = read({ amount });

    expect(reading.problems).toEqual({});
    expect(reading).toMatchObject({ terms: { amount: units } });
  });

  it.each([
    ['1,5', 'Enter the amount as plain digits, for example 10.00.'],
    ['0', 'Enter an amount greater than zero.'],
    ['1.1234567', 'This coin has at most 6 decimals.'],
  ])('is wrong as "%s"', (amount, problem) => {
    expect(read({ amount })).toMatchObject({ problems: { amount: problem }, terms: undefined });
  });
});

describe('the token of a draft', () => {
  const onBnbChain = (changes: Partial<LinkDraft>): Partial<LinkDraft> => ({
    network: NETWORKS.BSC,
    asset: OTHER_TOKEN,
    ...changes,
  });

  it('counts in its own decimals when the registry lists it, whatever the merchant typed', () => {
    const { terms, coin } = read(onBnbChain({ tokenAddress: BNB_CHAIN_USDC.toLowerCase(), tokenDecimals: '6', amount: '20' }));

    expect(coin).toEqual({ symbol: 'USDC', decimals: 18, isNative: false });
    expect(terms?.amount).toBe(20n * 10n ** 18n);
  });

  it('is found in the registry when the colons of a Sui coin are typed as %3A', () => {
    const suiUsdc = getSnapshot()
      .assets.find(({ network, symbol }) => network === SUI && symbol === 'USDC')
      ?.id.split('coin:')[1];
    expect(suiUsdc).toBeDefined();
    const { terms, coin } = read({
      network: SUI,
      address: SUI_DEST,
      asset: OTHER_TOKEN,
      tokenAddress: (suiUsdc ?? '').replaceAll('::', '%3A%3A'),
      tokenDecimals: '2',
      amount: '20',
    });

    expect(coin).toEqual({ symbol: 'USDC', decimals: 6, isNative: false });
    expect(terms?.amount).toBe(20_000_000n);
  });

  it('counts in the decimals that the merchant typed when the registry does not list it', () => {
    const { terms, coin } = read(onBnbChain({ tokenAddress: UNLISTED, tokenDecimals: '8', amount: '20' }));

    expect(coin).toEqual({ symbol: undefined, decimals: 8, isNative: false });
    expect(terms?.asset).toEqual({ address: UNLISTED, decimals: 8 });
    expect(terms?.amount).toBe(2_000_000_000n);
  });

  it.each(['', 'USDC', '0x1234', MERCHANT.replace('3C44', '3c44')])('is wrong as "%s"', (tokenAddress) => {
    const { problems, terms } = read(onBnbChain({ tokenAddress }));

    expect(problems).toEqual({ tokenAddress: 'Enter a valid token address on this network.' });
    expect(terms).toBeUndefined();
  });

  it.each(['', '19', '6x', '-1', '1.5'])('is wrong with "%s" decimals', (tokenDecimals) => {
    const { problems, coin } = read(onBnbChain({ tokenAddress: UNLISTED, tokenDecimals }));

    expect(problems).toEqual({ tokenDecimals: 'Enter the decimals of the token, from 0 to 18.' });
    expect(coin).toBeUndefined();
  });
});

describe('the address of a draft', () => {
  it('is read for its network', () => {
    const { terms } = read({ address: ` ${MERCHANT}\n` });

    expect(terms && bytesToHex(terms.destination)).toBe(MERCHANT.toLowerCase());
  });

  it('may not be missing', () => {
    expect(read({ address: ' ' }).problems).toEqual({ address: 'Enter your address.' });
  });

  it.each([
    ['an address of another network', BASE, SOL_DEST, 'Base'],
    ['a wrong checksum', BASE, MERCHANT.replace('3C44', '3c44'), 'Base'],
    ['the zero address on EVM', BASE, `0x${'0'.repeat(40)}`, 'Base'],
    ['the system program on Solana', SOLANA, '1'.repeat(32), 'Solana'],
    ['the zero address on Sui', SUI, `0x${'0'.repeat(64)}`, 'Sui'],
  ])('is wrong as %s', (_what, network, address, name) => {
    const { problems, terms } = readOn(network, address);

    expect(problems).toEqual({ address: `This isn't a valid address on ${name}. Copy it again from your wallet.` });
    expect(terms).toBeUndefined();
  });

  it.each([
    [SOLANA, SOL_DEST],
    [SUI, SUI_DEST],
  ])('is right on %s', (network, address) => {
    expect(readOn(network, address).problems).toEqual({});
  });
});
